import type { AuditRegel } from '../../audit/audittrail.js';
import type { Mediatype } from '../../documentinhoud/domain/inhoud.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { PersoonInHetKort } from '../../personen/application/personenopslag.js';
import type { Documentsoort, Herkomst } from '../domain/document.js';
import type { EindeZonderBesluit, MeldingGegevens } from './poorten.js';
import type { Betrokkenheidsrol } from './zaakopslag.js';
import type { Termijnfeiten } from './zaakkop.js';

// Poorten voor documenten (R-018; ADR-0030). De gegevens in de gemeentedatabase, in één transactie met de
// audit; de inhoud in de objectopslag (`documentinhoud/application/inhoudsopslag.ts`).

export interface NieuwDocument {
  readonly id: string;
  readonly melding: string;
  readonly soort: Documentsoort;
  readonly herkomst: Herkomst;
  /** Korte vrije tekst; kan persoonsgegevens bevatten. Nooit loggen. */
  readonly onderwerp: string;
  readonly mediatype: Mediatype;
  readonly grootte: number;
  readonly sha256: string;
  readonly objectsleutel: string;
  readonly objectversie: string;
  readonly toegevoegdDoor: string;
  /** ISO-tijdstip. */
  readonly toegevoegdOp: string;
  /** De sleutel van de inzending uit de werkplek (ADR-0046); zonder sleutel leeg. */
  readonly inzending?: string | undefined;
}

export interface OpgeslagenDocument extends NieuwDocument {
  /** Wie het document vrijgaf aan de inwoner en wanneer (ISO), of null. */
  readonly vrijgegeven: { readonly door: string; readonly tijdstip: string } | null;
}

export interface Documentopslag {
  /**
   * Lock op de melding tot het einde van de transactie (ADR-0033). De eerste stap van elke schrijvende
   * transactie op de melding; lees daarna de toewijzing opnieuw. Een tweede transactie wacht hier.
   */
  vergrendelMelding(id: string): Promise<void>;
  haalMelding(id: string): Promise<MeldingGegevens | undefined>;
  /** Van wie de zaak is, voor haar consulent (R-052). Pas na de toets van de toegang. */
  wieIsCliënt(melding: string): Promise<PersoonInHetKort | null>;
  /** Wat de termijn in de kop van de zaak nodig heeft (R-052). Pas na de toets van de toegang. */
  termijnfeiten(melding: string): Promise<Termijnfeiten>;
  /** De rollen van de persoon bij de melding, gelezen in deze transactie (na de lock: vers). */
  rollenBij(melding: string, persoon: string): Promise<Betrokkenheidsrol[]>;
  /** Hoe de zaak zonder besluit eindigde, zolang dat zo is (R-091 en R-092 van wmo-aanvraag), gelezen in deze transactie; anders null. */
  eindeVan(melding: string): Promise<EindeZonderBesluit | null>;
  /** De documenten bij de melding, in volgorde van toevoegen. */
  documenten(melding: string): Promise<OpgeslagenDocument[]>;
  document(id: string): Promise<OpgeslagenDocument | undefined>;
  /** Het document dat met deze sleutel binnenkwam, ook als het bij een andere melding hoort (ADR-0046). */
  documentBijInzending(inzending: string): Promise<OpgeslagenDocument | undefined>;
  voegDocumentToe(document: NieuwDocument): Promise<void>;
  geefVrij(document: string, door: string, tijdstip: string): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Documenttransacties {
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Documentopslag) => Promise<T>): Promise<T>;
}
