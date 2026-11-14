import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Documentsoort, Herkomst, Mediatype } from '../domain/document.js';
import type { MeldingGegevens } from './poorten.js';
import type { Betrokkenheidsrol } from './zaakopslag.js';

// Poorten voor documenten (R-018; ADR-0030). De gegevens in de gemeentedatabase, in één transactie met de
// audit; de inhoud in de objectopslag, per gemeente met de eigen sleutel.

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
  /** De rollen van de persoon bij de melding, gelezen in deze transactie (na de lock: vers). */
  rollenBij(melding: string, persoon: string): Promise<Betrokkenheidsrol[]>;
  /** De documenten bij de melding, in volgorde van toevoegen. */
  documenten(melding: string): Promise<OpgeslagenDocument[]>;
  document(id: string): Promise<OpgeslagenDocument | undefined>;
  voegDocumentToe(document: NieuwDocument): Promise<void>;
  geefVrij(document: string, door: string, tijdstip: string): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Documenttransacties {
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Documentopslag) => Promise<T>): Promise<T>;
}

/** De inhoud in de objectopslag (ADR-0030); de adapter is `Objectopslag`. */
export interface Inhoudsopslag {
  bewaar(
    gemeente: GemeenteId,
    inhoud: Uint8Array,
    mediatype: string,
  ): Promise<{ readonly sleutel: string; readonly versie: string; readonly sha256: string; readonly grootte: number }>;
  haal(
    gemeente: GemeenteId,
    opgeslagen: { readonly sleutel: string; readonly versie: string; readonly sha256: string },
  ): Promise<Uint8Array>;
}
