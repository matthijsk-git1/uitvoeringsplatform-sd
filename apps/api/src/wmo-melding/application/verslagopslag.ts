import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { PersoonInHetKort } from '../../personen/application/personenopslag.js';
import type { Afhandeling } from '../domain/correctie.js';
import type { Reactie } from '../domain/reactie.js';
import type { Onderwerp } from '../domain/verslag.js';
import type { MeldingGegevens } from './poorten.js';
import type { Termijnfeiten } from './zaakkop.js';

// Poort voor het verslag (R-011 t/m R-014; ADR-0028): alles in één transactie in de database van één
// gemeente. Het concept mag de consulent bijwerken; verstrekte versies (bouwstap D1b), reacties en
// correcties (D2) alleen toevoegen. Wie schrijft, neemt eerst de lock op de melding (ADR-0033).

export interface OpgeslagenConcept {
  readonly verslag: string;
  /** ISO-tijdstip. */
  readonly conceptversie: number;
  readonly bijgewerkt: string;
  readonly bijgewerktDoor: string;
  /** Alleen de onderwerpen die in het concept staan; de use case vult aan tot zeven. */
  readonly onderwerpen: readonly Onderwerp[];
}

/** Een verstrekte versie, zonder de onderwerpen. */
export interface Versie {
  readonly versie: number;
  /** ISO-tijdstip waarop de versie in het portaal toegankelijk werd (B-007 art. 2:19 onder b). */
  readonly verstrektOp: string;
  /** De persoon aan wie is verstrekt: de cliënt. */
  readonly verstrektAan: string;
}

/** De laatste reactie van de cliënt op een versie (R-015), met het tijdstip (ISO). */
export interface GegevenReactie extends Reactie {
  readonly tijdstip: string;
}

export interface VerstrekteVersie extends Versie {
  readonly onderwerpen: readonly Onderwerp[];
}

/** Een correctieverzoek zoals de cliënt het indiende (R-017; ADR-0029). De tekst nooit loggen. */
export interface NieuwCorrectieverzoek {
  readonly id: string;
  readonly verslag: string;
  readonly versie: number;
  readonly persoon: string;
  readonly tekst: string;
  /** ISO-tijdstip. */
  readonly ingediendOp: string;
  /** De sleutel van de inzending uit het portaal (ADR-0046); zonder sleutel leeg. */
  readonly inzending?: string | undefined;
}

/**
 * Het bericht bij een verstrekte versie (R-014, R-017, R-021; ADR-0031 en ADR-0028, aanvullingen 2026-12-06): voor de
 * cliënt, toegankelijk op het tijdstip van verstrekken, met een eigen willekeurig ID (KG11). Geen onderwerpen.
 */
export interface NieuwVerslagbericht {
  readonly id: string;
  readonly persoon: string;
  readonly melding: string;
  readonly verslag: string;
  readonly versie: number;
  /** ISO-tijdstip; gelijk aan `verstrektOp` van de versie. */
  readonly toegankelijkOp: string;
}

/**
 * Het bericht bij deze versie: aan wie verstrekt is (de cliënt), toegankelijk op het tijdstip van verstrekken
 * (B-007 art. 2:19 onder b), met het ID `B-<willekeurig>` zoals elk nieuw bericht (KG11).
 */
export function verslagbericht(id: string, melding: string, verslag: string, versie: Versie): NieuwVerslagbericht {
  return {
    id: `B-${id}`,
    persoon: versie.verstrektAan,
    melding,
    verslag,
    versie: versie.versie,
    toegankelijkOp: versie.verstrektOp,
  };
}

/** De uitkomst, met wie de consulent was en wanneer (ISO). */
export type GegevenAfhandeling = Afhandeling & { readonly door: string; readonly tijdstip: string };

export interface OpgeslagenCorrectieverzoek extends NieuwCorrectieverzoek {
  /** null zolang het verzoek open is. */
  readonly afhandeling: GegevenAfhandeling | null;
}

export interface Verslagopslag {
  /** De melding zonder lock: alleen om te lezen (ADR-0033). */
  haalMelding(id: string): Promise<MeldingGegevens | undefined>;
  /**
   * De eerste stap van elke schrijvende transactie op een melding (ADR-0033): een rij-lock op de melding
   * (`for no key update`) tot het einde van de transactie. Een tweede schrijver wacht en leest daarna de
   * verse stand. Geeft de melding, of undefined als die er niet is.
   */
  vergrendelMelding(id: string): Promise<MeldingGegevens | undefined>;
  /** Van wie de zaak is, voor haar consulent (R-052). Pas na de toets van de toegang. */
  wieIsCliënt(melding: string): Promise<PersoonInHetKort | null>;
  /** Wat de termijn in de kop van de zaak nodig heeft (R-052). Pas na de toets van de toegang. */
  termijnfeiten(melding: string): Promise<Termijnfeiten>;
  /** Het ID van het verslag bij deze melding, of undefined als er nog geen is. */
  verslagVan(melding: string): Promise<string | undefined>;
  /** Maakt de kop aan als die er nog niet is; geeft het ID van het verslag bij de melding. */
  maakVerslag(nieuwId: string, melding: string): Promise<string>;
  concept(verslag: string): Promise<OpgeslagenConcept | undefined>;
  /** Vervangt het concept: precies de zeven onderwerpen. */
  bewaarConcept(verslag: string, bijgewerkt: string, door: string, onderwerpen: readonly Onderwerp[]): Promise<void>;
  /** De verstrekte versies, oplopend. */
  versies(verslag: string): Promise<Versie[]>;
  /** De persoon met de rol cliënt bij de melding. */
  cliëntVan(melding: string): Promise<string | undefined>;
  /** Heeft de persoon ingestemd met berichten via het portaal (B-007 art. 2:8)? */
  heeftInstemming(persoon: string): Promise<boolean>;
  /** De laatste reactie op deze versie, of undefined. */
  laatsteReactie(verslag: string, versie: number): Promise<GegevenReactie | undefined>;
  voegReactieToe(verslag: string, versie: number, persoon: string, reactie: GegevenReactie): Promise<void>;
  /** Een momentopname: de versie en haar zeven onderwerpen; daarna verandert ze nooit meer. */
  voegVersieToe(verslag: string, versie: Versie, door: string, onderwerpen: readonly Onderwerp[]): Promise<void>;
  /** Het bericht bij een verstrekte versie, in dezelfde transactie als de versie (ADR-0028, aanvulling 2026-12-06). */
  voegVerslagberichtToe(bericht: NieuwVerslagbericht): Promise<void>;
  /** De onderwerpen van een verstrekte versie. */
  onderwerpenVan(verslag: string, versie: number): Promise<Onderwerp[]>;
  /** De correctieverzoeken bij het verslag, oplopend op het tijdstip van indienen. */
  correctieverzoeken(verslag: string): Promise<OpgeslagenCorrectieverzoek[]>;
  correctieverzoek(id: string): Promise<OpgeslagenCorrectieverzoek | undefined>;
  /** Het verzoek dat met deze sleutel binnenkwam, ook als het bij een ander verslag hoort (ADR-0046). */
  correctieverzoekBijInzending(inzending: string): Promise<OpgeslagenCorrectieverzoek | undefined>;
  voegCorrectieverzoekToe(verzoek: NieuwCorrectieverzoek): Promise<void>;
  /** Een taak `correctieverzoek` bij de melding, zonder eigenaar: die wordt afgeleid (ADR-0029). */
  voegCorrectietaakToe(melding: string, correctieverzoek: string): Promise<void>;
  /** De uitkomst van het verzoek, en de taak bij het verzoek afgehandeld door dezelfde, op hetzelfde tijdstip. */
  handelCorrectieverzoekAf(correctieverzoek: string, verslag: string, afhandeling: GegevenAfhandeling): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

/** Voor het portaal: het verslag bij een melding en de laatste verstrekte versie, buiten een transactie. */
export interface PortaalVerslagLezer {
  laatsteVersie(
    gemeente: GemeenteId,
    melding: string,
  ): Promise<{ readonly verslag: string; readonly versie: VerstrekteVersie | undefined } | undefined>;
  laatsteReactieOp(gemeente: GemeenteId, verslag: string, versie: number): Promise<GegevenReactie | undefined>;
  correctieverzoekenVan(gemeente: GemeenteId, verslag: string): Promise<OpgeslagenCorrectieverzoek[]>;
}

export interface Verslagtransacties {
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Verslagopslag) => Promise<T>): Promise<T>;
}
