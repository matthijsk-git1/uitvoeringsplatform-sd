import { type Kysely, sql } from 'kysely';

// Personen en hun rol in een zaak (ADR-0024 P1, P2, P4; R-006, R-007). Een persoon staat één keer
// in de gemeentedatabase en heeft geen domein; de betrokkenheid zegt welke rol een persoon in één
// melding heeft. Het BSN staat alleen hier, nooit in de audit of een log. Elk persoonsgegeven heeft
// een herkomst (DigiD, BRP of invoer); de herkomst zelf bevat geen kopie van het BSN.
// De app-rol mag personen, herkomst, betrokkenheden en taken lezen en toevoegen, niet wijzigen of
// verwijderen: nooit stil bijwerken of samenvoegen (P4). Het verslag kan de app-rol nu alleen lezen;
// schrijven komt met stap 5 van de walking skeleton.
const grants = sql`
  DO $$
  DECLARE
    rol text := 'app_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('GRANT SELECT, INSERT ON herkomst, persoon, betrokkenheid, taak TO %I', rol);
    EXECUTE format('GRANT SELECT ON verslag TO %I', rol);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('herkomst')
    .addColumn('id', 'text', (kolom) => kolom.primaryKey().defaultTo(sql`gen_random_uuid()::text`))
    .addColumn('soort', 'text', (kolom) => kolom.notNull())
    .addColumn('tijdstip', 'timestamptz', (kolom) => kolom.notNull().defaultTo(sql`now()`))
    .addCheckConstraint('herkomst_soort_geldig', sql`soort in ('digid', 'brp', 'invoer')`)
    .execute();

  await db.schema
    .createTable('persoon')
    .addColumn('id', 'text', (kolom) => kolom.primaryKey().defaultTo(sql`gen_random_uuid()::text`))
    .addColumn('bsn', 'text', (kolom) => kolom.unique())
    .addColumn('bsn_herkomst', 'text', (kolom) => kolom.references('herkomst.id'))
    .addColumn('voornamen', 'text')
    .addColumn('achternaam', 'text')
    .addColumn('geboortedatum', 'date')
    .addColumn('straat', 'text')
    .addColumn('huisnummer', 'text')
    .addColumn('postcode', 'text')
    .addColumn('woonplaats', 'text')
    .addColumn('gegevens_herkomst', 'text', (kolom) => kolom.notNull().references('herkomst.id'))
    .addCheckConstraint('persoon_bsn_negen_cijfers', sql`bsn ~ '^[0-9]{9}$'`)
    .addCheckConstraint('persoon_bsn_met_herkomst', sql`(bsn is null) = (bsn_herkomst is null)`)
    .execute();
  await db.schema
    .createIndex('persoon_achternaam_geboortedatum')
    .on('persoon')
    .columns(['achternaam', 'geboortedatum'])
    .execute();

  await db.schema.alterTable('melding').addColumn('hulpvraag', 'text').execute();

  await db.schema
    .createTable('betrokkenheid')
    .addColumn('melding', 'text', (kolom) => kolom.notNull().references('melding.id'))
    .addColumn('persoon', 'text', (kolom) => kolom.notNull().references('persoon.id'))
    .addColumn('rol', 'text', (kolom) => kolom.notNull())
    // Waarop de koppeling rust (R-006), en met welke herkomst.
    .addColumn('koppelgrond', 'text', (kolom) => kolom.notNull())
    .addColumn('koppelherkomst', 'text', (kolom) => kolom.notNull().references('herkomst.id'))
    .addPrimaryKeyConstraint('betrokkenheid_pk', ['melding', 'persoon', 'rol'])
    .addCheckConstraint('betrokkenheid_rol_geldig', sql`rol in ('cliënt', 'melder namens')`)
    .addCheckConstraint(
      'betrokkenheid_koppelgrond_geldig',
      sql`koppelgrond in ('gelijk BSN', 'geen bestaande persoon met dit BSN', 'zonder BSN')`,
    )
    .execute();
  // Precies één cliënt per melding.
  await sql`create unique index betrokkenheid_een_client on betrokkenheid (melding) where rol = 'cliënt'`.execute(db);
  await db.schema.createIndex('betrokkenheid_persoon').on('betrokkenheid').column('persoon').execute();

  await db.schema
    .createTable('taak')
    .addColumn('id', 'text', (kolom) => kolom.primaryKey().defaultTo(sql`gen_random_uuid()::text`))
    .addColumn('soort', 'text', (kolom) => kolom.notNull())
    .addColumn('melding', 'text', (kolom) => kolom.notNull().references('melding.id'))
    .addColumn('persoon', 'text', (kolom) => kolom.notNull().references('persoon.id'))
    .addColumn('kandidaat', 'text', (kolom) => kolom.notNull().references('persoon.id'))
    .addColumn('aangemaakt', 'timestamptz', (kolom) => kolom.notNull().defaultTo(sql`now()`))
    .addCheckConstraint('taak_soort_geldig', sql`soort in ('mogelijke dubbele persoon')`)
    .execute();

  // Minimaal verslag (stap 5 van de walking skeleton bouwt het uit).
  await db.schema
    .createTable('verslag')
    .addColumn('id', 'text', (kolom) => kolom.primaryKey())
    .addColumn('melding', 'text', (kolom) => kolom.notNull().references('melding.id'))
    .addColumn('tekst', 'text', (kolom) => kolom.notNull())
    .execute();

  await grants.execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('verslag').execute();
  await db.schema.dropTable('taak').execute();
  await db.schema.dropTable('betrokkenheid').execute();
  await db.schema.alterTable('melding').dropColumn('hulpvraag').execute();
  await db.schema.dropTable('persoon').execute();
  await db.schema.dropTable('herkomst').execute();
}
