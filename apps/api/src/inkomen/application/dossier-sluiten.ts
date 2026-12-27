import type { Doel } from '../../autorisatie/domain/doel.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { hoogste } from './beoordeling-lezen.js';
import { InkomensstandPastNiet } from './inkomensfouten.js';
import { type Dossierstand, leesBewaring, leesDossierstand } from './dossierstand.js';
import {
  BEOORDELEN,
  type EigenAanvraag,
  eigenAanvraag,
  leesBijEigenAanvraag,
  werkOnderLock,
} from './eigen-aanvraag.js';
import { auditregelVanMedewerker, heeftDoel, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { AanvraagMetToewijzing, Inkomenswerkopslag, Inkomenswerktransacties } from './inkomenswerkopslag.js';
import type { Dossierpunt } from '../domain/dossier.js';
import { bijstandszaakkopVan, type MetBijstandszaakkop } from './zaakkop.js';

// R-071 Een dossier sluiten (docs/context/inkomen/regels.md; ADR-0047; V-I15). De consulent van de aanvraag sluit het, pas als er niets meer openstaat. Komt er
// daarna iets bij, dan is het vanzelf weer open en sluit het later opnieuw, met een eigen rij. Een gesloten dossier staat in geen lijst met werk; met het
// zaaknummer is het terug te vinden, want de Raad kan de eigen bijdrage ook lang na het sluiten nog verlagen (R-070).

const SLUITEN = 'dossier sluiten';
const VERDELEN: Doel = 'inkomen werk verdelen';
const TEAMLEIDER = 'inkomensteamleider';

/** Er staat nog iets open: 409 met precies wat (V-I15). */
export class InkomensdossierNietTeSluiten extends InkomensstandPastNiet {
  constructor(readonly openstaand: readonly Dossierpunt[]) {
    super('er staat nog iets open');
    this.name = 'InkomensdossierNietTeSluiten';
  }
}

export interface DossierVoorDeConsulent extends Dossierstand, MetBijstandszaakkop {
  readonly aanvraag: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  /** ISO-tijdstip, of null zolang het dossier open is. */
  readonly geslotenOp: string | null;
  /** Hoe lang het gesloten dossier blijft, of `geen categorie`; null zolang het open is. */
  readonly bewaring: Awaited<ReturnType<typeof leesBewaring>>;
}

/** Vaste velden: een test bewaakt dat er geen veld bij komt. */
export const DOSSIER_VELDEN = [
  'zaakkop',
  'aanvraag',
  'zaaknummer',
  'geslotenOp',
  'openstaand',
  'sluitenVanaf',
  'bezwaarTot',
  'bewaring',
] as const satisfies readonly (keyof DossierVoorDeConsulent)[];

/** Wat er van een gesloten dossier te zien is voor wie het opzoekt; geen inwoner en geen bedrag. */
export interface GeslotenDossier {
  readonly id: string;
  readonly zaaknummer: string;
  /** ISO-tijdstip. */
  readonly geslotenOp: string;
  /** Het team, voor de teamleider die het aan een ander geeft. */
  readonly team: string;
  /** Intern ID van de inkomensconsulent bij wie het ligt. */
  readonly consulent: string | null;
}

export class InkomensdossierSluiten {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  inzien(consulent: Inkomensmedewerker, id: string): Promise<DossierVoorDeConsulent> {
    return leesBijEigenAanvraag(this.transacties, consulent, id, async (opslag, aanvraag) => {
      const dossier = await toonDossier(opslag, consulent, aanvraag, dagInNederland(this.nu()));
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'raadplegen', id, BEOORDELEN));
      return dossier;
    });
  }

  sluit(consulent: Inkomensmedewerker, id: string): Promise<DossierVoorDeConsulent> {
    const regel = (handeling: string) => auditregelVanMedewerker(consulent, handeling, id, BEOORDELEN);
    return werkOnderLock(
      this.transacties,
      consulent,
      regel,
      SLUITEN,
      async (opslag) => {
        await opslag.vergrendelAanvraag(id);
        const aanvraag = await eigenAanvraag(opslag, consulent, id);
        return aanvraag === undefined ? { weigering: new InkomensaanvraagNietGevonden() } : { klaar: aanvraag };
      },
      async (opslag, aanvraag) => {
        if (aanvraag.geslotenOp !== null) return { weigering: new InkomensstandPastNiet('dossier al gesloten') };
        const tijdstip = this.nu();
        const vandaag = dagInNederland(tijdstip);
        const { openstaand } = await leesDossierstand(opslag, id, vandaag);
        if (openstaand.length > 0) return { weigering: new InkomensdossierNietTeSluiten(openstaand) };
        // Komt de betaling net nu terug, dan is het dossier vanzelf weer open: de stand telt, niet deze rij.
        const betaling = (await opslag.laatsteBetaalopdracht(id))?.kenmerk ?? null;
        const feit = hoogste(await opslag.feiten(id));
        await opslag.voegSluitingToe({ aanvraag: id, feit, betaling, actor: consulent.id, tijdstip });
        await opslag.schrijfAudit(regel(SLUITEN));
        return { klaar: await toonDossier(opslag, consulent, { ...aanvraag, geslotenOp: tijdstip }, vandaag) };
      },
    );
  }

  /**
   * Een gesloten dossier op zaaknummer: voor de consulent bij wie het ligt, of voor de teamleider van het team, die het aan een ander kan geven. Elk ander antwoord is
   * "bestaat niet"; ook bij een open dossier, want dat staat in de lijst.
   */
  async zoek(medewerker: Inkomensmedewerker, zaaknummer: string): Promise<GeslotenDossier> {
    const leidt = heeftDoel(medewerker, TEAMLEIDER, VERDELEN);
    const gevonden = await this.transacties.binnen(medewerker.gemeente, async (opslag) => {
      const id = await opslag.aanvraagMetZaaknummer(zaaknummer);
      const aanvraag = id === undefined ? undefined : await opslag.aanvraag(id);
      const eigen = id === undefined ? undefined : await eigenAanvraag(opslag, medewerker, id);
      const vanTeam =
        leidt &&
        aanvraag !== undefined &&
        (await opslag.teamsGeleidDoor(medewerker.id)).some((t) => t.id === aanvraag.team);
      const dossier = eigen ?? (vanTeam ? aanvraag : undefined);
      const doel = eigen === undefined && leidt ? VERDELEN : BEOORDELEN;
      if (dossier === undefined || dossier.geslotenOp === null) {
        await opslag.schrijfAudit(auditregelVanMedewerker(medewerker, 'raadplegen geweigerd', zaaknummer, doel));
        return undefined;
      }
      await opslag.schrijfAudit(auditregelVanMedewerker(medewerker, 'raadplegen', dossier.id, doel));
      return toonGesloten(dossier, dossier.geslotenOp);
    });
    if (gevonden === undefined) throw new InkomensaanvraagNietGevonden();
    return gevonden;
  }
}

const toonGesloten = (
  { id, zaaknummer, team, toewijzing }: AanvraagMetToewijzing,
  geslotenOp: string,
): GeslotenDossier => ({
  id,
  zaaknummer,
  geslotenOp,
  team,
  consulent: toewijzing?.consulent ?? null,
});

async function toonDossier(
  opslag: Inkomenswerkopslag,
  { gemeente }: Inkomensmedewerker,
  aanvraag: EigenAanvraag,
  vandaag: Kalenderdatum,
): Promise<DossierVoorDeConsulent> {
  const { id, zaaknummer, geslotenOp } = aanvraag;
  const zaakkop = await bijstandszaakkopVan(opslag, gemeente, aanvraag, vandaag);
  const stand = await leesDossierstand(opslag, id, vandaag);
  if (geslotenOp === null) return { zaakkop, aanvraag: id, zaaknummer, geslotenOp, ...stand, bewaring: null };
  const bewaring = await leesBewaring(opslag, id, dagInNederland(geslotenOp), stand.bezwaarTot);
  // Een gesloten dossier vraagt nergens meer om.
  return { zaakkop, aanvraag: id, zaaknummer, geslotenOp, ...stand, sluitenVanaf: null, bewaring };
}
