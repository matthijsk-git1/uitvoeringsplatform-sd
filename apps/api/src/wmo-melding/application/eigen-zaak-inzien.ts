import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Bsn } from '../../personen/domain/koppelen.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { binnenDeTabel } from '../../kalender/domain/feestdagen.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { meldingsdatumUit } from '../domain/meldingsdatum.js';
import { bepaalOnderzoekstermijn } from '../domain/onderzoekstermijn.js';
import { bepaalPlangelegenheid } from '../domain/plangelegenheid.js';
import { type AanvragenMogelijk, aanvragenMogelijk } from '../domain/reactie.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { actorVanInwoner } from '../../personen/application/actor-van-inwoner.js';
import { GeenInwoner, type Inwoner } from '../../personen/application/inwoner.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import type { AuditSchrijver, EindeZonderBesluit } from './poorten.js';
import type { Betrokkenheidsrol } from './zaakopslag.js';

// R-007: de inhoud van een melding ziet in het portaal alleen de cliënt (ADR-0024 P3, P6). Doel
// `eigen zaak volgen` (B-001, art. 5.3.2). De melder namens krijgt 404 en een auditregel. Het verslag
// staat hier niet in: dat krijgt een eigen route, alleen met verstrekte versies (ADR-0028).

/** De onderzoekstermijn zoals de inwoner hem ziet (R-001); onbekend als de feestdagentabel het jaar niet dekt. */
export interface TermijnVoorDeInwoner {
  /** JJJJ-MM-DD, of null als het einde niet te bepalen is (ADR-0015, aanvulling 2026-12-22). */
  readonly einddatum: Kalenderdatum | null;
  readonly uitleg: string;
}

/** Wat de cliënt van de eigen melding ziet. */
export interface EigenZaak {
  readonly id: string;
  /** Hetzelfde nummer als de medewerker ziet (R-051). */
  readonly zaaknummer: string;
  /** JJJJ-MM-DD */
  readonly meldingsdatum: string;
  /** Ook `gesloten` (R-092 van wmo-aanvraag). */
  readonly status: string;
  readonly onderzoekstermijn: TermijnVoorDeInwoner;
  readonly hulpvraag: string | null;
  /** Is er een verstrekte versie van het verslag? Dan verwijst het portaal ernaar (ADR-0028). */
  readonly verslagVerstrekt: boolean;
  /** Kan de inwoner nu een aanvraag doen (R-016, B-001 art. 2.3.2 lid 9)? De aanvraag zelf volgt in briefing E. */
  readonly aanvragenMogelijk: AanvragenMogelijk;
  /**
   * Het persoonlijk plan (R-020): het einde van de wettelijke plangelegenheid (R-001; een later plan wordt
   * toch aangenomen, R-VB3), of null als dat niet te bepalen is, en wanneer de eigen plannen binnenkwamen (ISO).
   */
  readonly persoonlijkPlan: { readonly totEnMet: Kalenderdatum | null; readonly ontvangen: readonly string[] };
  /** De gemeente stuurde de zaak door of sloot haar (R-091 en R-092 van wmo-aanvraag), of null. Waarom, staat in het bericht of de brief. */
  readonly einde: EindeZonderBesluit | null;
}

/** Vaste velden; een test bewaakt dat er geen bij komt (P6). */
export const EIGEN_ZAAK_VELDEN = [
  'id',
  'zaaknummer',
  'meldingsdatum',
  'status',
  'onderzoekstermijn',
  'hulpvraag',
  'verslagVerstrekt',
  'aanvragenMogelijk',
  'persoonlijkPlan',
  'einde',
] as const satisfies readonly (keyof EigenZaak)[];

/** Een regel in de lijst van eigen meldingen (P3 Mijn zaak), zonder hulpvraag of verslag. */
export interface EigenMelding {
  readonly id: string;
  /** Het zaaknummer (R-051). */
  readonly zaaknummer: string;
  /** JJJJ-MM-DD */
  readonly meldingsdatum: string;
  readonly status: string;
  readonly onderzoekstermijn: TermijnVoorDeInwoner;
}

export const EIGEN_MELDING_VELDEN = [
  'id',
  'zaaknummer',
  'meldingsdatum',
  'status',
  'onderzoekstermijn',
] as const satisfies readonly (keyof EigenMelding)[];

/** Zoals de opslag een melding geeft; de termijn rekent de use case uit. */
export interface OpgeslagenZaak {
  readonly id: string;
  readonly zaaknummer: string;
  /** JJJJ-MM-DD */
  readonly meldingsdatum: string;
  readonly status: string;
  readonly hulpvraag: string | null;
  /** ISO-tijdstip van de eerste verstrekte versie van het verslag, of null. */
  readonly eersteVerstrekking: string | null;
  /** Wanneer de persoonlijke plannen van de inwoner binnenkwamen (ISO), oudste eerst. */
  readonly persoonlijkePlannen: readonly string[];
  /** Null of weggelaten: niet doorgestuurd of gesloten. De opslag vult het altijd. */
  readonly einde?: EindeZonderBesluit | null;
}
export type OpgeslagenMelding = Omit<EigenMelding, 'onderzoekstermijn'>;

export interface PortaalLezer {
  /** Het interne ID van de persoon met dit BSN in de eigen gemeente. */
  persoonMetBsn(gemeente: GemeenteId, bsn: Bsn): Promise<string | undefined>;
  rollenBij(gemeente: GemeenteId, melding: string, persoon: string): Promise<Betrokkenheidsrol[]>;
  zaak(gemeente: GemeenteId, melding: string): Promise<OpgeslagenZaak | undefined>;
  /** De meldingen waarin deze persoon cliënt is, nieuwste eerst. */
  meldingenAlsCliënt(gemeente: GemeenteId, persoon: string): Promise<OpgeslagenMelding[]>;
}

const DOEL: Doel = 'eigen zaak volgen';

/** [P] De tekst voor de inwoner, zonder de reden in het systeem. */
const ONBEKENDE_TERMIJN = 'De uiterste datum van het onderzoek is voor deze melding niet te berekenen.';

function termijn(meldingsdatum: string): TermijnVoorDeInwoner {
  return binnenDeTabel(
    () => {
      const { einddatum, uitleg } = bepaalOnderzoekstermijn(kalenderdatum(meldingsdatum));
      return { einddatum, uitleg };
    },
    () => ({ einddatum: null, uitleg: ONBEKENDE_TERMIJN }),
  );
}

/** Het einde van de wettelijke plangelegenheid, of null als het niet te bepalen is. */
const eindePlangelegenheid = (meldingsdatum: string): Kalenderdatum | null =>
  binnenDeTabel(
    () => bepaalPlangelegenheid(kalenderdatum(meldingsdatum)).totEnMet,
    () => null,
  );

export class EigenZaakInzien {
  constructor(
    private readonly lezer: PortaalLezer,
    private readonly audit: AuditSchrijver,
    private readonly vandaag: () => Kalenderdatum,
  ) {}

  async inzien(inwoner: Inwoner, id: string): Promise<EigenZaak> {
    const { gemeente } = inwoner;
    // [P] De eigen persoon opzoeken om de actor te bepalen is geen raadpleging (ADR-0025); [Q] laten toetsen.
    const persoon = await this.lezer.persoonMetBsn(gemeente, inwoner.bsn);
    const rollen = persoon === undefined ? [] : await this.lezer.rollenBij(gemeente, id, persoon);
    const toegestaan =
      inwoner.rollen.includes('inwoner') && toetsDoel(inwoner.rollen, DOEL).toegestaan && rollen.includes('cliënt');
    const zaak = toegestaan ? await this.lezer.zaak(gemeente, id) : undefined;

    await this.audit.schrijf(gemeente, {
      // Zonder persoon in de gemeente de inlog, met actortype `inlog` (ADR-0025, aanvulling 2026-11-12).
      ...actorVanInwoner(inwoner, persoon),
      handeling: zaak ? 'raadplegen' : 'raadplegen geweigerd',
      objecttype: 'melding',
      objectId: id,
      doel: DOEL,
    });
    if (!zaak) throw new MeldingNietGevonden();
    return {
      id: zaak.id,
      zaaknummer: zaak.zaaknummer,
      meldingsdatum: zaak.meldingsdatum,
      status: zaak.status,
      onderzoekstermijn: termijn(zaak.meldingsdatum),
      hulpvraag: zaak.hulpvraag,
      verslagVerstrekt: zaak.eersteVerstrekking !== null,
      // Na het doorsturen kan dat hier niet meer; bij een gesloten zaak wel, en dan gaat ze weer open.
      aanvragenMogelijk:
        zaak.einde?.soort === 'doorgestuurd'
          ? { mogelijk: false, reden: null }
          : aanvragenMogelijk(
              zaak.eersteVerstrekking === null ? null : meldingsdatumUit(zaak.eersteVerstrekking),
              termijn(zaak.meldingsdatum).einddatum,
              this.vandaag(),
            ),
      persoonlijkPlan: {
        totEnMet: eindePlangelegenheid(zaak.meldingsdatum),
        ontvangen: zaak.persoonlijkePlannen,
      },
      einde: zaak.einde ?? null,
    };
  }
}

/**
 * De lijst van eigen meldingen (P3): alleen meldingen waarin de inwoner cliënt is, een auditregel per
 * getoonde melding (zoals de werkvoorraad, ADR-0015). Nog geen persoon: een lege lijst, niets geraadpleegd.
 */
export class EigenMeldingenBekijken {
  constructor(
    private readonly lezer: PortaalLezer,
    private readonly audit: AuditSchrijver,
  ) {}

  async bekijk(inwoner: Inwoner): Promise<EigenMelding[]> {
    if (!inwoner.rollen.includes('inwoner') || !toetsDoel(inwoner.rollen, DOEL).toegestaan) throw new GeenInwoner();
    const { gemeente } = inwoner;
    const persoon = await this.lezer.persoonMetBsn(gemeente, inwoner.bsn);
    if (persoon === undefined) return [];

    const meldingen = await this.lezer.meldingenAlsCliënt(gemeente, persoon);
    for (const melding of meldingen) {
      await this.audit.schrijf(gemeente, {
        actor: persoon,
        actortype: 'persoon',
        handeling: 'raadplegen',
        objecttype: 'melding',
        objectId: melding.id,
        doel: DOEL,
      });
    }
    return meldingen.map((m) => ({
      id: m.id,
      zaaknummer: m.zaaknummer,
      meldingsdatum: m.meldingsdatum,
      status: m.status,
      onderzoekstermijn: termijn(m.meldingsdatum),
    }));
  }
}
