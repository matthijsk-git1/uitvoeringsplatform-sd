import { type Kysely, sql } from 'kysely';

// Documenten bij een melding (R-018; ADR-0030; besluiten-briefing-d.md punt 7). De inhoud staat in de
// objectopslag; hier wat het document is en waar de inhoud staat: de objectsleutel, de versie en het
// SHA-256. Vrijgeven aan de inwoner is een eigen rij, één per document; "zichtbaar voor de inwoner" wordt
// afgeleid (ADR-0029). De app-rol voegt aan beide alleen toe.
const grants = sql`
  DO $$
  DECLARE
    rol text := 'app_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('GRANT SELECT, INSERT ON document, documentvrijgave TO %I', rol);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('document')
    .addColumn('id', 'text', (kolom) => kolom.primaryKey())
    .addColumn('melding', 'text', (kolom) => kolom.notNull().references('melding.id'))
    .addColumn('soort', 'text', (kolom) => kolom.notNull())
    .addColumn('herkomst', 'text', (kolom) => kolom.notNull())
    .addColumn('onderwerp', 'text', (kolom) => kolom.notNull())
    .addColumn('mediatype', 'text', (kolom) => kolom.notNull())
    .addColumn('grootte', 'integer', (kolom) => kolom.notNull())
    .addColumn('sha256', 'text', (kolom) => kolom.notNull())
    .addColumn('objectsleutel', 'text', (kolom) => kolom.notNull().unique())
    .addColumn('objectversie', 'text', (kolom) => kolom.notNull())
    .addColumn('toegevoegd_door', 'text', (kolom) => kolom.notNull())
    .addColumn('toegevoegd_op', 'timestamptz', (kolom) => kolom.notNull())
    .addCheckConstraint(
      'document_soort_geldig',
      sql`soort in ('medisch advies', 'offerte', 'persoonlijk plan', 'overig')`,
    )
    .addCheckConstraint('document_herkomst_geldig', sql`herkomst in ('inwoner', 'consulent', 'externe partij')`)
    .addCheckConstraint('document_mediatype_geldig', sql`mediatype in ('application/pdf', 'image/jpeg', 'image/png')`)
    .addCheckConstraint('document_onderwerp_kort', sql`char_length(btrim(onderwerp)) between 1 and 200`)
    .addCheckConstraint('document_grootte_geldig', sql`grootte between 1 and 5242880`)
    .addCheckConstraint('document_sha256_hex', sql`sha256 ~ '^[0-9a-f]{64}$'`)
    .execute();
  await db.schema.createIndex('document_melding').on('document').column('melding').execute();

  await db.schema
    .createTable('documentvrijgave')
    .addColumn('document', 'text', (kolom) => kolom.primaryKey().references('document.id'))
    .addColumn('vrijgegeven_door', 'text', (kolom) => kolom.notNull())
    .addColumn('tijdstip', 'timestamptz', (kolom) => kolom.notNull())
    .execute();

  await grants.execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('documentvrijgave').execute();
  await db.schema.dropTable('document').execute();
}
