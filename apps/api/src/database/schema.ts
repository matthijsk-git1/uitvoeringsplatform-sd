import type { ColumnType, Generated } from 'kysely';

/** Databaseschema van een gemeentedatabase, met de hand bijgehouden (ADR-0011). */
export interface Schema {
  melding: MeldingTabel;
  audit: AuditTabel;
}

export interface MeldingTabel {
  id: string;
  /** Kalenderdatum JJJJ-MM-DD, zonder tijdzone (zie pg-typeparser in gemeente-databases.ts). */
  meldingsdatum: string;
  /** Intern ID van de consulent, geen naam. */
  toegewezen_aan: string | null;
  /** nieuw | in behandeling | afgerond (R-004); standaard nieuw, met een check in de database. */
  status: ColumnType<string, string | undefined, string>;
}

/** Append-only; de app-rol heeft alleen SELECT en INSERT (ADR-0012). */
export interface AuditTabel {
  /** bigserial; pg levert bigint als string. */
  id: Generated<string>;
  tijdstip: Generated<Date>;
  gemeente: string;
  actor: string;
  handeling: string;
  objecttype: string;
  object_id: string;
  doel: string;
}
