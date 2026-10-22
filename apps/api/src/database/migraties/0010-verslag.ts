import { type Kysely, sql } from 'kysely';

// Het verslag van het onderzoek (ADR-0028; R-011 t/m R-014). `verslag` blijft de kop, één per melding.
// - `verslagconcept` en `conceptonderwerp`: wat de consulent schrijft; de app-rol mag ze bijwerken.
// - `verslagversie` en `versieonderwerp`: de momentopname bij verstrekken. De app-rol voegt alleen toe,
//   zodat een verstrekte versie nooit verandert, zonder trigger.
// - De kolom `verslag.tekst` gaat weg. Er stonden alleen synthetische testgegevens in; staat er toch
//   tekst, dan stopt de migratie, in plaats van gegevens weg te gooien.
const geenTekst = sql`
  DO $$
  BEGIN
    IF EXISTS (SELECT 1 FROM verslag WHERE tekst IS NOT NULL) THEN
      RAISE EXCEPTION 'verslag.tekst bevat gegevens; migratie 0010 gooit die niet weg (ADR-0028)';
    END IF;
  END
  $$`;

const grants = sql`
  DO $$
  DECLARE
    rol text := 'app_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('GRANT INSERT ON verslag TO %I', rol);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON verslagconcept, conceptonderwerp TO %I', rol);
    EXECUTE format('GRANT SELECT, INSERT ON verslagversie, versieonderwerp TO %I', rol);
  END
  $$`;

const LETTER = sql`letter in ('a', 'b', 'c', 'd', 'e', 'f', 'g')`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await geenTekst.execute(db);
  await db.schema.alterTable('verslag').dropColumn('tekst').execute();
  await db.schema.alterTable('verslag').addUniqueConstraint('verslag_een_per_melding', ['melding']).execute();

  await db.schema
    .createTable('verslagconcept')
    .addColumn('verslag', 'text', (kolom) => kolom.primaryKey().references('verslag.id'))
    .addColumn('bijgewerkt', 'timestamptz', (kolom) => kolom.notNull())
    .addColumn('bijgewerkt_door', 'text', (kolom) => kolom.notNull())
    .execute();

  await db.schema
    .createTable('conceptonderwerp')
    .addColumn('verslag', 'text', (kolom) => kolom.notNull().references('verslagconcept.verslag'))
    .addColumn('letter', 'text', (kolom) => kolom.notNull())
    .addColumn('inhoud', 'text')
    .addColumn('niet_van_toepassing_reden', 'text')
    .addColumn('herkomst', 'text')
    .addPrimaryKeyConstraint('conceptonderwerp_pk', ['verslag', 'letter'])
    .addCheckConstraint('conceptonderwerp_letter_geldig', LETTER)
    .addCheckConstraint('conceptonderwerp_niet_beide', sql`inhoud is null or niet_van_toepassing_reden is null`)
    .execute();

  await db.schema
    .createTable('verslagversie')
    .addColumn('verslag', 'text', (kolom) => kolom.notNull().references('verslag.id'))
    .addColumn('versie', 'integer', (kolom) => kolom.notNull())
    .addColumn('verstrekt_op', 'timestamptz', (kolom) => kolom.notNull())
    .addColumn('verstrekt_aan', 'text', (kolom) => kolom.notNull().references('persoon.id'))
    .addColumn('verstrekt_door', 'text', (kolom) => kolom.notNull())
    .addPrimaryKeyConstraint('verslagversie_pk', ['verslag', 'versie'])
    .addCheckConstraint('verslagversie_versie_positief', sql`versie > 0`)
    .execute();

  // Een verstrekte versie is volledig: elk onderwerp heeft inhoud, of niet van toepassing met een reden.
  await db.schema
    .createTable('versieonderwerp')
    .addColumn('verslag', 'text', (kolom) => kolom.notNull())
    .addColumn('versie', 'integer', (kolom) => kolom.notNull())
    .addColumn('letter', 'text', (kolom) => kolom.notNull())
    .addColumn('inhoud', 'text')
    .addColumn('niet_van_toepassing_reden', 'text')
    .addColumn('herkomst', 'text')
    .addPrimaryKeyConstraint('versieonderwerp_pk', ['verslag', 'versie', 'letter'])
    .addForeignKeyConstraint('versieonderwerp_versie_fk', ['verslag', 'versie'], 'verslagversie', ['verslag', 'versie'])
    .addCheckConstraint('versieonderwerp_letter_geldig', LETTER)
    .addCheckConstraint('versieonderwerp_precies_een', sql`(inhoud is null) <> (niet_van_toepassing_reden is null)`)
    .execute();

  await grants.execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('versieonderwerp').execute();
  await db.schema.dropTable('verslagversie').execute();
  await db.schema.dropTable('conceptonderwerp').execute();
  await db.schema.dropTable('verslagconcept').execute();
  await db.schema.alterTable('verslag').dropConstraint('verslag_een_per_melding').execute();
  await db.schema.alterTable('verslag').addColumn('tekst', 'text').execute();
}
