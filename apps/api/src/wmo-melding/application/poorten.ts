import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Status } from '../domain/status.js';

// Poorten van de applicatielaag (ADR-0001). De adapters in ../adapters implementeren ze.

export interface MeldingGegevens {
  readonly id: string;
  /** JJJJ-MM-DD */
  readonly meldingsdatum: string;
  /** Intern ID van de consulent (sub uit het token). */
  readonly toegewezenAan: string | null;
  readonly status: Status;
}

export interface MeldingenLezer {
  toegewezenAan(gemeente: GemeenteId, consulentId: string): Promise<MeldingGegevens[]>;
  haal(gemeente: GemeenteId, id: string): Promise<MeldingGegevens | undefined>;
}

/** Een statusovergang, alleen geldig als de melding nog deze status en toewijzing heeft. */
export interface StatusWijziging {
  readonly id: string;
  readonly van: Status;
  readonly naar: Status;
  readonly toegewezenAan: string;
}

export interface MeldingenSchrijver {
  /**
   * Wijzigt de status en schrijft de auditregel in één transactie, alleen als de melding nog
   * status `van` heeft en nog aan `toegewezenAan` is toegewezen. Geeft false als dat niet meer
   * zo is (gelijktijdig gewijzigd); dan is er niets geschreven.
   */
  wijzigStatus(gemeente: GemeenteId, wijziging: StatusWijziging, audit: AuditRegel): Promise<boolean>;
}

export interface AuditSchrijver {
  schrijf(gemeente: GemeenteId, regel: AuditRegel): Promise<void>;
}

/** Wie het vraagt: intern ID en gemeente uit het token. */
export interface Consulent {
  readonly id: string;
  readonly gemeente: GemeenteId;
}
