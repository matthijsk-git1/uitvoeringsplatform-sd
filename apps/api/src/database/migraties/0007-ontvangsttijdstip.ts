import { type Kysely, sql } from 'kysely';

// Het exacte ontvangsttijdstip van een melding (R-001, aanvulling; GC-050). Bestaande meldingen krijgen
// null: hun tijdstip is onbekend en wordt niet gegokt [P]. Meldingsdatum en ontvangsttijdstip
// veranderen na ontvangst nooit meer; daarom mag de app-rol voortaan alleen status en toewijzing
// wijzigen (ADR-0012: de app-rol krijgt alleen wat hier expliciet staat).
const grants = sql`
  DO $$
  DECLARE
    rol text := 'app_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('REVOKE UPDATE ON melding FROM %I', rol);
    EXECUTE format('GRANT UPDATE (status, toegewezen_aan) ON melding TO %I', rol);
  END
  $$`;

const terug = sql`
  DO $$
  DECLARE
    rol text := 'app_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('REVOKE UPDATE (status, toegewezen_aan) ON melding FROM %I', rol);
    EXECUTE format('GRANT UPDATE ON melding TO %I', rol);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('melding').addColumn('ontvangen_op', 'timestamptz').execute();
  await grants.execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await terug.execute(db);
  await db.schema.alterTable('melding').dropColumn('ontvangen_op').execute();
}
