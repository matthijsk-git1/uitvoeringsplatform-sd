import { type Kysely, sql } from 'kysely';

// De app-rol wordt afgeleid uit de databasenaam (gemeente_<naam> -> app_<naam>). Draait als
// beheerrol; de app-rol krijgt alleen wat hier expliciet staat (ADR-0012).
const grants = sql`
  DO $$
  DECLARE
    rol text := 'app_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON melding TO %I', rol);
    EXECUTE format('GRANT SELECT, INSERT ON audit TO %I', rol);
    EXECUTE format('GRANT USAGE ON SEQUENCE audit_id_seq TO %I', rol);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('melding')
    .addColumn('id', 'text', (kolom) => kolom.primaryKey())
    .addColumn('meldingsdatum', 'date', (kolom) => kolom.notNull())
    .addColumn('toegewezen_aan', 'text')
    .execute();

  await db.schema
    .createTable('audit')
    .addColumn('id', 'bigserial', (kolom) => kolom.primaryKey())
    .addColumn('tijdstip', 'timestamptz', (kolom) => kolom.notNull().defaultTo(sql`now()`))
    .addColumn('gemeente', 'text', (kolom) => kolom.notNull())
    .addColumn('actor', 'text', (kolom) => kolom.notNull())
    .addColumn('handeling', 'text', (kolom) => kolom.notNull())
    .addColumn('objecttype', 'text', (kolom) => kolom.notNull())
    .addColumn('object_id', 'text', (kolom) => kolom.notNull())
    .addColumn('doel', 'text', (kolom) => kolom.notNull())
    .execute();

  await grants.execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('audit').execute();
  await db.schema.dropTable('melding').execute();
}
