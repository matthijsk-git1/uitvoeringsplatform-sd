import { type Kysely, sql } from 'kysely';

// Correctie van het verslag en het afhandelen van taken (R-017; ADR-0029; besluiten-briefing-d.md punt 12,
// 16 en 20). Afleiden in plaats van bijwerken:
// - `correctieverzoek` blijft zoals de cliënt het indiende, bij een verstrekte versie;
// - `correctieafhandeling` is de uitkomst, één per verzoek: `verwerkt` met de nieuwe versie, of
//   `niet overgenomen` met uitleg;
// - een taak `correctieverzoek` heeft geen opgeslagen eigenaar en status: de eigenaar volgt uit de
//   toewijzing van de melding, de status uit `taakafhandeling` (één per taak).
// De app-rol voegt aan deze tabellen alleen toe.
const grants = sql`
  DO $$
  DECLARE
    rol text := 'app_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('GRANT SELECT, INSERT ON correctieverzoek, correctieafhandeling, taakafhandeling TO %I', rol);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('correctieverzoek')
    .addColumn('id', 'text', (kolom) => kolom.primaryKey())
    .addColumn('verslag', 'text', (kolom) => kolom.notNull())
    .addColumn('versie', 'integer', (kolom) => kolom.notNull())
    .addColumn('persoon', 'text', (kolom) => kolom.notNull().references('persoon.id'))
    .addColumn('tekst', 'text', (kolom) => kolom.notNull())
    .addColumn('ingediend_op', 'timestamptz', (kolom) => kolom.notNull())
    .addForeignKeyConstraint('correctieverzoek_versie_fk', ['verslag', 'versie'], 'verslagversie', [
      'verslag',
      'versie',
    ])
    .addCheckConstraint('correctieverzoek_tekst_gevuld', sql`char_length(btrim(tekst)) > 0`)
    .execute();
  await db.schema.createIndex('correctieverzoek_verslag').on('correctieverzoek').column('verslag').execute();

  await db.schema
    .createTable('correctieafhandeling')
    .addColumn('correctieverzoek', 'text', (kolom) => kolom.primaryKey().references('correctieverzoek.id'))
    .addColumn('verslag', 'text', (kolom) => kolom.notNull())
    .addColumn('uitkomst', 'text', (kolom) => kolom.notNull())
    .addColumn('nieuwe_versie', 'integer')
    .addColumn('uitleg', 'text')
    .addColumn('afgehandeld_door', 'text', (kolom) => kolom.notNull())
    .addColumn('tijdstip', 'timestamptz', (kolom) => kolom.notNull())
    .addForeignKeyConstraint('correctieafhandeling_versie_fk', ['verslag', 'nieuwe_versie'], 'verslagversie', [
      'verslag',
      'versie',
    ])
    .addCheckConstraint(
      'correctieafhandeling_compleet',
      sql`(uitkomst = 'verwerkt' and nieuwe_versie is not null and uitleg is null)
        or (uitkomst = 'niet overgenomen' and nieuwe_versie is null and char_length(btrim(uitleg)) > 0)`,
    )
    .execute();

  await db.schema
    .alterTable('taak')
    .addColumn('correctieverzoek', 'text', (kolom) => kolom.references('correctieverzoek.id'))
    .execute();
  await db.schema.alterTable('taak').dropConstraint('taak_compleet_per_soort').execute();
  await db.schema.alterTable('taak').dropConstraint('taak_soort_geldig').execute();
  await db.schema
    .alterTable('taak')
    .addCheckConstraint(
      'taak_soort_geldig',
      sql`soort in ('mogelijke dubbele persoon', 'overdracht', 'correctieverzoek')`,
    )
    .execute();
  await db.schema
    .alterTable('taak')
    .addCheckConstraint(
      'taak_compleet_per_soort',
      sql`(soort = 'mogelijke dubbele persoon' and persoon is not null and kandidaat is not null)
        or (soort = 'overdracht' and eigenaar is not null and status = 'open')
        or (soort = 'correctieverzoek' and correctieverzoek is not null and eigenaar is null and status is null)`,
    )
    .execute();
  await sql`create unique index taak_een_per_correctieverzoek on taak (correctieverzoek) where correctieverzoek is not null`.execute(
    db,
  );
  await db.schema.createIndex('taak_melding').on('taak').column('melding').execute();

  await db.schema
    .createTable('taakafhandeling')
    .addColumn('taak', 'text', (kolom) => kolom.primaryKey().references('taak.id'))
    .addColumn('afgehandeld_door', 'text', (kolom) => kolom.notNull())
    .addColumn('tijdstip', 'timestamptz', (kolom) => kolom.notNull())
    .execute();

  await grants.execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('taakafhandeling').execute();
  await db.deleteFrom('taak').where('soort', '=', 'correctieverzoek').execute();
  await db.schema.dropIndex('taak_melding').execute();
  await db.schema.dropIndex('taak_een_per_correctieverzoek').execute();
  await db.schema.alterTable('taak').dropConstraint('taak_compleet_per_soort').execute();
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
  await db.schema.alterTable('taak').dropColumn('correctieverzoek').execute();
  await db.schema.dropTable('correctieafhandeling').execute();
  await db.schema.dropTable('correctieverzoek').execute();
}
