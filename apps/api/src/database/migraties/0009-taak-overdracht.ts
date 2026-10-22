import { type Kysely, sql } from 'kysely';

// De taak `overdracht` (ADR-0027; R-010; GC-044, GC-047): een seintje aan de nieuwe consulent na
// herverdelen of overdragen, met een eigenaar en een status. Eén tabel `taak` voor elke soort; een check
// per soort bepaalt welke kolommen verplicht zijn. De app-rol voegt taken alleen toe (migratie 0005);
// een taak afhandelen bestaat nog niet, dus de status is nu altijd `open`.

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('taak')
    .alterColumn('persoon', (kolom) => kolom.dropNotNull())
    .alterColumn('kandidaat', (kolom) => kolom.dropNotNull())
    .addColumn('eigenaar', 'text')
    .addColumn('status', 'text')
    .execute();
  await db.schema.alterTable('taak').dropConstraint('taak_soort_geldig').execute();
  await db.schema
    .alterTable('taak')
    .addCheckConstraint('taak_soort_geldig', sql`soort in ('mogelijke dubbele persoon', 'overdracht')`)
    .execute();
  await db.schema
    .alterTable('taak')
    .addCheckConstraint(
      'taak_compleet_per_soort',
      sql`(soort = 'mogelijke dubbele persoon' and persoon is not null and kandidaat is not null)
        or (soort = 'overdracht' and eigenaar is not null and status = 'open')`,
    )
    .execute();
  await db.schema.createIndex('taak_eigenaar').on('taak').column('eigenaar').execute();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.deleteFrom('taak').where('soort', '=', 'overdracht').execute();
  await db.schema.dropIndex('taak_eigenaar').execute();
  await db.schema.alterTable('taak').dropConstraint('taak_compleet_per_soort').execute();
  await db.schema.alterTable('taak').dropConstraint('taak_soort_geldig').execute();
  await db.schema
    .alterTable('taak')
    .addCheckConstraint('taak_soort_geldig', sql`soort in ('mogelijke dubbele persoon')`)
    .execute();
  await db.schema
    .alterTable('taak')
    .dropColumn('status')
    .dropColumn('eigenaar')
    .alterColumn('kandidaat', (kolom) => kolom.setNotNull())
    .alterColumn('persoon', (kolom) => kolom.setNotNull())
    .execute();
}
