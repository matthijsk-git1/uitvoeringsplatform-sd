import { type Kysely, sql } from 'kysely';

// Berichten in het portaal en de voorkeur voor een kennisgeving (R-021; ADR-0031). Een bericht is een
// momentopname zoals het toegankelijk werd (B-007 art. 2:19 onder b, 2:25); de voorkeur (adres en aan of
// uit, B-007 art. 2:10 lid 1) is per rij, de laatste telt. De app-rol voegt aan beide alleen toe.
const grants = sql`
  DO $$
  DECLARE
    rol text := 'app_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('GRANT SELECT, INSERT ON bericht, kennisgevingvoorkeur TO %I', rol);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('bericht')
    .addColumn('id', 'text', (kolom) => kolom.primaryKey())
    .addColumn('persoon', 'text', (kolom) => kolom.notNull().references('persoon.id'))
    .addColumn('melding', 'text', (kolom) => kolom.notNull().references('melding.id'))
    .addColumn('soort', 'text', (kolom) => kolom.notNull())
    .addColumn('inhoud', 'jsonb', (kolom) => kolom.notNull())
    .addColumn('toegankelijk_op', 'timestamptz', (kolom) => kolom.notNull())
    .addCheckConstraint('bericht_soort_geldig', sql`soort in ('ontvangstbevestiging')`)
    .execute();
  await db.schema.createIndex('bericht_persoon').on('bericht').columns(['persoon', 'toegankelijk_op']).execute();

  await db.schema
    .createTable('kennisgevingvoorkeur')
    .addColumn('id', 'text', (kolom) => kolom.primaryKey().defaultTo(sql`gen_random_uuid()::text`))
    .addColumn('persoon', 'text', (kolom) => kolom.notNull().references('persoon.id'))
    .addColumn('adres', 'text')
    .addColumn('wil_kennisgeving', 'boolean', (kolom) => kolom.notNull())
    .addColumn('tijdstip', 'timestamptz', (kolom) => kolom.notNull())
    .addCheckConstraint(
      'kennisgevingvoorkeur_adres_geldig',
      sql`adres is null or (char_length(adres) between 3 and 254 and adres like '%_@_%')`,
    )
    .addCheckConstraint('kennisgevingvoorkeur_aan_met_adres', sql`not wil_kennisgeving or adres is not null`)
    .execute();
  await db.schema
    .createIndex('kennisgevingvoorkeur_persoon')
    .on('kennisgevingvoorkeur')
    .columns(['persoon', 'tijdstip'])
    .execute();

  await grants.execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('kennisgevingvoorkeur').execute();
  await db.schema.dropTable('bericht').execute();
}
