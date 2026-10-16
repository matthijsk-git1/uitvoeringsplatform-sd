import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';

// Poorten van de applicatielaag (ADR-0001). De adapters in ../adapters implementeren ze.

export interface MeldingGegevens {
  readonly id: string;
  /** JJJJ-MM-DD */
  readonly meldingsdatum: string;
  /** Intern ID van de consulent (sub uit het token). */
  readonly toegewezenAan: string | null;
}

export interface MeldingenLezer {
  toegewezenAan(gemeente: GemeenteId, consulentId: string): Promise<MeldingGegevens[]>;
  haal(gemeente: GemeenteId, id: string): Promise<MeldingGegevens | undefined>;
}

export interface AuditSchrijver {
  schrijf(gemeente: GemeenteId, regel: AuditRegel): Promise<void>;
}

/** Wie het vraagt: intern ID en gemeente uit het token. */
export interface Consulent {
  readonly id: string;
  readonly gemeente: GemeenteId;
}
