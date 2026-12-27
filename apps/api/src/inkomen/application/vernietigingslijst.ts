import { toetsUitzondering } from '../../archief/domain/vernietigingslijst.js';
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
// het eigen team vaste velden zonder de inhoud, en geeft akkoord of zondert uit. Hier gaat niets weg: dat doet een commando van het beheer.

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

export interface Uitzondering {
  readonly reden?: string | undefined;
  readonly einddatum?: Kalenderdatum | undefined;
}

/** Het dossier zoals het nu op de lijst staat, of undefined als het er niet op staat. */
function opDeLijst(
  zaak: GeslotenZaak,
  categorieen: readonly Inkomenscategorie[],
  oordelen: readonly Inkomensoordeel[],
  vandaag: Kalenderdatum,
): DossierOpDeLijst | undefined {
  const geslotenOp = dagInNederland(zaak.geslotenOp);
  const bewaring = bewaringVanInkomensdossier({ ...zaak, geslotenOp }, categorieen);
  const plaats = plaatsVanDossier(bewaring, zaak.geslotenOp, oordelen, vandaag);
  if (bewaring === GEEN_CATEGORIE || !plaats.opDeLijst) return undefined;
  const { categorie, grondslag, vroegsteDagVanVernietigen } = bewaring;
  const { id, zaaknummer } = zaak;
  return { id, zaaknummer, categorie, grondslag, geslotenOp, vroegsteDagVanVernietigen, stand: plaats.stand };
}

export class InkomensVernietigingslijst {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Wat het langst aan de beurt is, staat eerst. Een auditregel per getoond dossier. */
  async bekijk(teamleider: Inkomensmedewerker): Promise<readonly DossierOpDeLijst[]> {
    if (!heeftDoel(teamleider, TEAMLEIDER, DOEL)) throw new GeenInkomensrol();
    const vandaag = dagInNederland(this.nu());
    return this.transacties.binnen(teamleider.gemeente, async (opslag) => {
      const teams = (await opslag.teamsGeleidDoor(teamleider.id)).map((t) => t.id);
      const zaken = await opslag.geslotenZakenVan(teams);
      const categorieen = await opslag.bewaarcategorieen();
      const oordelen = await opslag.vernietigingsoordelen(zaken.map((z) => z.id));
      const lijst = zaken
        .flatMap((zaak) => opDeLijst(zaak, categorieen, oordelen.get(zaak.id) ?? [], vandaag) ?? [])
        .sort(
          (a, b) =>
            a.vroegsteDagVanVernietigen.localeCompare(b.vroegsteDagVanVernietigen) ||
            a.zaaknummer.localeCompare(b.zaaknummer),
        );
      for (const { id } of lijst) {
        await opslag.schrijfAudit(auditregelVanMedewerker(teamleider, 'raadplegen', id, DOEL));
      }
      return lijst;
    });
  }

  /** Akkoord kan alleen als de teamleider zegt dat er geen bezwaar of beroep loopt: het systeem weet dat niet (A4). */
  async geefAkkoord(teamleider: Inkomensmedewerker, id: string, geenBezwaar: boolean): Promise<DossierOpDeLijst> {
    return this.#oordeel(teamleider, id, 'akkoord', async (opslag, dossier, vastgelegd) => {
      if (dossier.stand === 'akkoord') return { weigering: new InkomensstandPastNiet('al akkoord') };
      if (!geenBezwaar) return { weigering: new InkomensinvoerGeweigerd('bezwaar niet nagegaan') };
      await opslag.voegVernietigingsoordeelToe({ ...vastgelegd, geenBezwaar, reden: null, einddatum: null });
      return { klaar: { ...dossier, stand: 'akkoord' } };
    });
  }

  /** Tot en met de einddatum staat het dossier niet op de lijst; daarna wacht het weer op controle. Trekt ook een akkoord in. */
  async zonderUit(
    teamleider: Inkomensmedewerker,
    id: string,
    { reden = '', einddatum }: Uitzondering,
  ): Promise<{ readonly id: string; readonly uitgezonderdTotEnMet: Kalenderdatum }> {
    return this.#oordeel(teamleider, id, 'uitzondering', async (opslag, _, vastgelegd) => {
      const fout = toetsUitzondering(reden, einddatum, dagInNederland(vastgelegd.tijdstip));
      if (fout !== null || einddatum === undefined) {
        return { weigering: new InkomensinvoerGeweigerd(fout ?? 'einddatum ontbreekt') };
      }
      await opslag.voegVernietigingsoordeelToe({ ...vastgelegd, geenBezwaar: false, reden: reden.trim(), einddatum });
      return { klaar: { id, uitgezonderdTotEnMet: einddatum } };
    });
  }

  /** Onder de lock op de aanvraag opnieuw getoetst: wie het team leidt, en of het dossier nu op de lijst staat. */
  #oordeel<S extends keyof typeof HANDELING, T>(
    teamleider: Inkomensmedewerker,
    id: string,
    oordeel: S,
    legVast: (
      opslag: Inkomenswerkopslag,
      dossier: DossierOpDeLijst,
      vastgelegd: {
        readonly aanvraag: string;
        readonly oordeel: S;
        readonly geslotenOp: string;
        readonly actor: string;
        readonly tijdstip: string;
      },
    ) => Promise<{ readonly klaar: T } | { readonly weigering: Error }>,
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
        const dossier = zaak && opDeLijst(zaak, categorieen, eerdere, dagInNederland(tijdstip));
        if (zaak === undefined || dossier === undefined) {
          return { weigering: new InkomensstandPastNiet('niet op de lijst') };
        }
        const { geslotenOp } = zaak;
        const gedaan = await legVast(opslag, dossier, {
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
