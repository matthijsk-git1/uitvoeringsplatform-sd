import { type Kysely, sql } from 'kysely';

// ADR-0028. Een bestaand concept begint bij 1. De teller staat los van de verstrekte versies.
// De bestaande tabelrechten gelden ook voor deze kolom (migratie 0010).
const OPDRACHTEN = [
  'ALTER TABLE verslagconcept ADD COLUMN IF NOT EXISTS conceptversie integer NOT NULL DEFAULT 1 CHECK (conceptversie > 0)',
];
const TERUG = ['ALTER TABLE verslagconcept DROP COLUMN IF EXISTS conceptversie'];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of OPDRACHTEN) await sql.raw(opdracht).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of TERUG) await sql.raw(opdracht).execute(db);
}
