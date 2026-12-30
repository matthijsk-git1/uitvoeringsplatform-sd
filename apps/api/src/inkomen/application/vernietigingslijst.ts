import { laatsteOordeel, toetsUitzondering } from '../../archief/domain/vernietigingslijst.js';
import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  type BewaringVanInkomensdossier,
  bewaringVanInkomensdossier,
  GEEN_CATEGORIE,
  type Inkomenscategorie,
} from '../domain/bewaring.js';
import { type Inkomensoordeel, plaatsVanDossier, type StandOpDeLijst } from '../domain/vernietigingslijst.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { werkOnderLock } from './eigen-aanvraag.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './inkomensfouten.js';
import { auditregelVanMedewerker, GeenInkomensrol, heeftDoel, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { Inkomenswerkopslag, Inkomenswerktransacties } from './inkomenswerkopslag.js';
import type { GeslotenZaak } from './vernietigingslijstopslag.js';

// R-073 De vernietigingslijst van Inkomen (docs/context/inkomen/regels.md; ADR-0041, aanvulling 2026-12-27). De inkomensteamleider ziet van de gesloten dossiers van
// het eigen team vaste velden zonder de inhoud, en geeft akkoord of zondert uit. Wat is uitgezonderd, staat in een eigen overzicht met de reden (V-I35). Hier gaat
// niets weg: dat doet een commando van het beheer.

const DOEL: Doel = 'bewaartermijn inkomen bewaken';
const TEAMLEIDER = 'inkomensteamleider';
const HANDELING = { akkoord: 'akkoord op vernietigen', uitzondering: 'uitzonderen van vernietigen' } as const;

export interface DossierOpDeLijst {
  readonly id: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  readonly categorie: BewaringVanInkomensdossier['categorie'];
  readonly grondslag: string;
  readonly geslotenOp: Kalenderdatum;
  readonly vroegsteDagVanVernietigen: Kalenderdatum;
  readonly stand: StandOpDeLijst;
}

/** Vaste velden zonder de inhoud: geen inwoner, consulent of bedrag. Een test bewaakt dat er geen veld bij komt. */
export const DOSSIER_OP_DE_LIJST_VELDEN = [
  'id',
  'zaaknummer',
  'categorie',
  'grondslag',
  'geslotenOp',
  'vroegsteDagVanVernietigen',
  'stand',
] as const satisfies readonly (keyof DossierOpDeLijst)[];

/** Een dossier dat nu is uitgezonderd (V-I35). Van het dossier niet meer dan op de lijst; de reden is vrije tekst van de teamleider. */
export interface UitgezonderdDossier {
  readonly id: string;
  readonly zaaknummer: string;
  readonly geslotenOp: Kalenderdatum;
  readonly uitgezonderdTotEnMet: Kalenderdatum;
  readonly reden: string;
  /** De weergavenaam van wie het vastlegde, of null als die er niet is. */
  readonly door: string | null;
  readonly vastgelegdOp: Kalenderdatum;
  /** Welk oordeel dit is; gaat mee als iemand de laatste dag wijzigt. */
  readonly uitzondering: number;
}

/** Een test bewaakt dat er geen veld bij komt. */
export const UITGEZONDERD_DOSSIER_VELDEN = [
  'id',
  'zaaknummer',
  'geslotenOp',
  'uitgezonderdTotEnMet',
  'reden',
  'door',
  'vastgelegdOp',
  'uitzondering',
] as const satisfies readonly (keyof UitgezonderdDossier)[];

export interface Uitzondering {
  readonly reden?: string | undefined;
  readonly einddatum?: Kalenderdatum | undefined;
  /** De uitzondering uit het overzicht die iemand vervangt; zonder dit gaat het om een dossier op de lijst. */
  readonly vervangt?: number | undefined;
}

/** Waar een gesloten dossier nu staat: op de lijst, bij de uitgezonderde dossiers, of nergens (undefined). */
type Plek =
  | { readonly opDeLijst: DossierOpDeLijst }
  | { readonly uitgezonderd: Inkomensoordeel & { readonly einddatum: Kalenderdatum } };

function plekVan(
  zaak: GeslotenZaak,
  categorieen: readonly Inkomenscategorie[],
  oordelen: readonly Inkomensoordeel[],
  vandaag: Kalenderdatum,
): Plek | undefined {
  const geslotenOp = dagInNederland(zaak.geslotenOp);
  const bewaring = bewaringVanInkomensdossier({ ...zaak, geslotenOp }, categorieen);
  const plaats = plaatsVanDossier(bewaring, zaak.geslotenOp, oordelen, vandaag);
  if (bewaring === GEEN_CATEGORIE) return undefined;
  if (plaats.opDeLijst) {
    const { categorie, grondslag, vroegsteDagVanVernietigen } = bewaring;
    const { id, zaaknummer } = zaak;
    const { stand } = plaats;
    return { opDeLijst: { id, zaaknummer, categorie, grondslag, geslotenOp, vroegsteDagVanVernietigen, stand } };
  }
  const laatste = plaats.reden === 'uitgezonderd' ? laatsteOordeel(oordelen, vandaag) : null;
  if (laatste === null || laatste.einddatum === null) return undefined;
  return { uitgezonderd: { ...laatste, einddatum: laatste.einddatum } };
}

export class InkomensVernietigingslijst {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Wat het langst aan de beurt is, staat eerst. Een auditregel per getoond dossier. */
  async bekijk(teamleider: Inkomensmedewerker): Promise<readonly DossierOpDeLijst[]> {
    return this.#toon(teamleider, async (_, plekken) =>
      plekken
        .flatMap(({ plek }) => ('opDeLijst' in plek ? plek.opDeLijst : []))
        .sort(
          (a, b) =>
            a.vroegsteDagVanVernietigen.localeCompare(b.vroegsteDagVanVernietigen) ||
            a.zaaknummer.localeCompare(b.zaaknummer),
        ),
    );
  }

  /** De uitgezonderde dossiers (V-I35): wat het eerst weer op de lijst komt, staat eerst. Een auditregel per getoond dossier. */
  async bekijkUitgezonderd(teamleider: Inkomensmedewerker): Promise<readonly UitgezonderdDossier[]> {
    return this.#toon(teamleider, async (opslag, plekken) => {
      const uitgezonderd = plekken.flatMap(({ zaak, plek }) =>
        'uitgezonderd' in plek ? { zaak, oordeel: plek.uitgezonderd } : [],
      );
      const vastgelegd = await opslag.uitzonderingen(uitgezonderd.map(({ oordeel }) => oordeel.volgnummer));
      return uitgezonderd
        .map(({ zaak, oordeel }) => ({
          id: zaak.id,
          zaaknummer: zaak.zaaknummer,
          geslotenOp: dagInNederland(zaak.geslotenOp),
          uitgezonderdTotEnMet: oordeel.einddatum,
          reden: vastgelegd.get(oordeel.volgnummer)?.reden ?? '',
          door: vastgelegd.get(oordeel.volgnummer)?.door ?? null,
          vastgelegdOp: oordeel.dag,
          uitzondering: oordeel.volgnummer,
        }))
        .sort(
          (a, b) =>
            a.uitgezonderdTotEnMet.localeCompare(b.uitgezonderdTotEnMet) || a.zaaknummer.localeCompare(b.zaaknummer),
        );
    });
  }

  /** Akkoord kan alleen als de teamleider zegt dat er geen bezwaar of beroep loopt: het systeem weet dat niet (A4). */
  async geefAkkoord(teamleider: Inkomensmedewerker, id: string, geenBezwaar: boolean): Promise<DossierOpDeLijst> {
    return this.#oordeel(teamleider, id, 'akkoord', async (opslag, plek, vastgelegd) => {
      if (!('opDeLijst' in plek)) return { weigering: new InkomensstandPastNiet('niet op de lijst') };
      const dossier = plek.opDeLijst;
      if (dossier.stand === 'akkoord') return { weigering: new InkomensstandPastNiet('al akkoord') };
      if (!geenBezwaar) return { weigering: new InkomensinvoerGeweigerd('bezwaar niet nagegaan') };
      await opslag.voegVernietigingsoordeelToe({ ...vastgelegd, geenBezwaar, reden: null, einddatum: null });
      return { klaar: { ...dossier, stand: 'akkoord' } };
    });
  }

  /**
   * Tot en met de einddatum staat het dossier niet op de lijst; daarna wacht het weer op controle. Trekt ook een akkoord in. Een andere einddatum is een nieuw
   * oordeel met een eigen reden, en gaat alleen door als de uitzondering die de teamleider zag nog geldt.
   */
  async zonderUit(
    teamleider: Inkomensmedewerker,
    id: string,
    { reden = '', einddatum, vervangt }: Uitzondering,
  ): Promise<{ readonly id: string; readonly uitgezonderdTotEnMet: Kalenderdatum }> {
    const pastNiet = vervangt === undefined ? 'niet op de lijst' : 'uitzondering geldt niet meer';
    return this.#oordeel(
      teamleider,
      id,
      'uitzondering',
      async (opslag, plek, vastgelegd) => {
        const past =
          vervangt === undefined
            ? 'opDeLijst' in plek
            : 'uitgezonderd' in plek && plek.uitgezonderd.volgnummer === vervangt;
        if (!past) return { weigering: new InkomensstandPastNiet(pastNiet) };
        const fout = toetsUitzondering(reden, einddatum, dagInNederland(vastgelegd.tijdstip));
        if (fout !== null || einddatum === undefined) {
          return { weigering: new InkomensinvoerGeweigerd(fout ?? 'einddatum ontbreekt') };
        }
        await opslag.voegVernietigingsoordeelToe({ ...vastgelegd, geenBezwaar: false, reden: reden.trim(), einddatum });
        return { klaar: { id, uitgezonderdTotEnMet: einddatum } };
      },
      pastNiet,
    );
  }

  /** De gesloten dossiers van de eigen teams met hun plek; wat `kies` ervan teruggeeft, krijgt een auditregel. */
  async #toon<T extends { readonly id: string }>(
    teamleider: Inkomensmedewerker,
    kies: (
      opslag: Inkomenswerkopslag,
      plekken: readonly { readonly zaak: GeslotenZaak; readonly plek: Plek }[],
    ) => Promise<readonly T[]>,
  ): Promise<readonly T[]> {
    if (!heeftDoel(teamleider, TEAMLEIDER, DOEL)) throw new GeenInkomensrol();
    const vandaag = dagInNederland(this.nu());
    return this.transacties.binnen(teamleider.gemeente, async (opslag) => {
      const teams = (await opslag.teamsGeleidDoor(teamleider.id)).map((t) => t.id);
      const zaken = await opslag.geslotenZakenVan(teams);
      const categorieen = await opslag.bewaarcategorieen();
      const oordelen = await opslag.vernietigingsoordelen(zaken.map((z) => z.id));
      const getoond = await kies(
        opslag,
        zaken.flatMap((zaak) => {
          const plek = plekVan(zaak, categorieen, oordelen.get(zaak.id) ?? [], vandaag);
          return plek === undefined ? [] : { zaak, plek };
        }),
      );
      for (const { id } of getoond) {
        await opslag.schrijfAudit(auditregelVanMedewerker(teamleider, 'raadplegen', id, DOEL));
      }
      return getoond;
    });
  }

  /** Onder de lock op de aanvraag opnieuw getoetst: wie het team leidt, en waar het dossier nu staat. */
  #oordeel<S extends keyof typeof HANDELING, T>(
    teamleider: Inkomensmedewerker,
    id: string,
    oordeel: S,
    legVast: (
      opslag: Inkomenswerkopslag,
      plek: Plek,
      vastgelegd: {
        readonly aanvraag: string;
        readonly oordeel: S;
        readonly geslotenOp: string;
        readonly actor: string;
        readonly tijdstip: string;
      },
    ) => Promise<{ readonly klaar: T } | { readonly weigering: Error }>,
    /** De weigering als het dossier open is, of nog niet aan de beurt. */
    pastNiet: 'niet op de lijst' | 'uitzondering geldt niet meer' = 'niet op de lijst',
  ): Promise<T> {
    const regel = (handeling: string): AuditRegel => auditregelVanMedewerker(teamleider, handeling, id, DOEL);
    const nietGevonden = { weigering: new InkomensaanvraagNietGevonden() };
    return werkOnderLock(
      this.transacties,
      teamleider,
      regel,
      HANDELING[oordeel],
      async (opslag) => {
        if (!heeftDoel(teamleider, TEAMLEIDER, DOEL)) return nietGevonden;
        if ((await opslag.aanvraag(id)) === undefined) return nietGevonden;
        await opslag.vergrendelAanvraag(id);
        const team = (await opslag.aanvraag(id))?.team;
        const eigen = (await opslag.teamsGeleidDoor(teamleider.id)).some((t) => t.id === team);
        return eigen ? { klaar: id } : nietGevonden;
      },
      async (opslag) => {
        const tijdstip = this.nu();
        const zaak = await opslag.geslotenZaak(id);
        const eerdere = (await opslag.vernietigingsoordelen([id])).get(id) ?? [];
        const categorieen = await opslag.bewaarcategorieen();
        const plek = zaak && plekVan(zaak, categorieen, eerdere, dagInNederland(tijdstip));
        if (zaak === undefined || plek === undefined) {
          return { weigering: new InkomensstandPastNiet(pastNiet) };
        }
        const { geslotenOp } = zaak;
        const gedaan = await legVast(opslag, plek, {
          aanvraag: id,
          oordeel,
          geslotenOp,
          actor: teamleider.id,
          tijdstip,
        });
        if ('klaar' in gedaan) await opslag.schrijfAudit(regel(HANDELING[oordeel]));
        return gedaan;
      },
    );
  }
}
