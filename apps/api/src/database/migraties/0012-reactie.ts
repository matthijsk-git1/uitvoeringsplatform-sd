import { type Kysely, sql } from 'kysely';

// De reactie van de cliënt op een verstrekte versie van het verslag (R-015; ADR-0029; besluiten-briefing-d.md
// punt 4, 12 en 20): drie losse antwoorden. De app-rol voegt alleen toe; een tweede reactie op dezelfde
// versie is een nieuwe rij, en de laatste telt.
const grants = sql`
  DO $$
  DECLARE
    rol text := 'app_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('GRANT SELECT, INSERT ON reactie TO %I', rol);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('reactie')
    .addColumn('id', 'text', (kolom) => kolom.primaryKey().defaultTo(sql`gen_random_uuid()::text`))
    .addColumn('verslag', 'text', (kolom) => kolom.notNull())
    .addColumn('versie', 'integer', (kolom) => kolom.notNull())
    .addColumn('persoon', 'text', (kolom) => kolom.notNull().references('persoon.id'))
    .addColumn('tijdstip', 'timestamptz', (kolom) => kolom.notNull())
    .addColumn('over_verslag', 'text', (kolom) => kolom.notNull())
    .addColumn('over_oplossing', 'text', (kolom) => kolom.notNull())
    .addColumn('over_aanvraag', 'text', (kolom) => kolom.notNull())
    .addForeignKeyConstraint('reactie_versie_fk', ['verslag', 'versie'], 'verslagversie', ['verslag', 'versie'])
    .addCheckConstraint('reactie_verslag_geldig', sql`over_verslag in ('klopt', 'klopt niet')`)
    .addCheckConstraint('reactie_oplossing_geldig', sql`over_oplossing in ('eens', 'niet eens', 'niet opgegeven')`)
    .addCheckConstraint('reactie_aanvraag_geldig', sql`over_aanvraag in ('wil aanvragen', 'ziet af', 'niet opgegeven')`)
    .execute();
  await db.schema.createIndex('reactie_versie').on('reactie').columns(['verslag', 'versie', 'tijdstip']).execute();
  await grants.execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('reactie').execute();
}
