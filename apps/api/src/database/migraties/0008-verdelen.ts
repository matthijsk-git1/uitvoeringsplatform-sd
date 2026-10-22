import { type Kysely, sql } from 'kysely';

// Verdelen (ADR-0027; R-009). Verdeelregels met een versie per team, afwezigheid, de geschiedenis van
// toewijzingen en het signaal voor de teamleider, allemaal in de database van de gemeente.
// - De app-rol mag verdeelregels en afwezigheid alleen lezen; beheer bestaat nog niet, testgegevens
//   zet de beheerrol klaar (zoals teams, ADR-0020).
// - Aan `toewijzing` en `signaal` voegt de app-rol alleen toe; de geschiedenis groeit alleen.
// - Een melding kan een wijkcode hebben; hoe die wordt bepaald, valt buiten deze stap (GC-038).
const grants = sql`
  DO $$
  DECLARE
    rol text := 'app_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('GRANT SELECT ON verdeelregel, verdeelregel_wijk, afwezigheid TO %I', rol);
    EXECUTE format('GRANT SELECT, INSERT ON toewijzing, signaal TO %I', rol);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('melding').addColumn('wijkcode', 'text').execute();

  // Per team één regel, met oplopende versies; de hoogste versie geldt.
  await db.schema
    .createTable('verdeelregel')
    .addColumn('id', 'text', (kolom) => kolom.notNull())
    .addColumn('versie', 'integer', (kolom) => kolom.notNull())
    .addColumn('team', 'text', (kolom) => kolom.notNull().references('team.id'))
    .addColumn('soort', 'text', (kolom) => kolom.notNull())
    .addPrimaryKeyConstraint('verdeelregel_pk', ['id', 'versie'])
    .addUniqueConstraint('verdeelregel_team_versie', ['team', 'versie'])
    .addCheckConstraint('verdeelregel_soort_geldig', sql`soort in ('wijk', 'caseload')`)
    .addCheckConstraint('verdeelregel_versie_positief', sql`versie > 0`)
    .execute();

  await db.schema
    .createTable('verdeelregel_wijk')
    .addColumn('regel', 'text', (kolom) => kolom.notNull())
    .addColumn('versie', 'integer', (kolom) => kolom.notNull())
    .addColumn('wijkcode', 'text', (kolom) => kolom.notNull())
    .addColumn('consulent', 'text', (kolom) => kolom.notNull())
    .addPrimaryKeyConstraint('verdeelregel_wijk_pk', ['regel', 'versie', 'wijkcode'])
    .addForeignKeyConstraint('verdeelregel_wijk_regel_fk', ['regel', 'versie'], 'verdeelregel', ['id', 'versie'])
    .execute();

  await db.schema
    .createTable('afwezigheid')
    .addColumn('id', 'text', (kolom) => kolom.primaryKey().defaultTo(sql`gen_random_uuid()::text`))
    .addColumn('medewerker', 'text', (kolom) => kolom.notNull())
    .addColumn('van', 'date', (kolom) => kolom.notNull())
    .addColumn('tot_en_met', 'date', (kolom) => kolom.notNull())
    .addCheckConstraint('afwezigheid_periode', sql`van <= tot_en_met`)
    .execute();
  await db.schema.createIndex('afwezigheid_medewerker').on('afwezigheid').column('medewerker').execute();

  // Elke toewijzing, ook "geen consulent". Herverdelen en overdragen (stap 3b) gebruiken reden en
  // toelichting; de checks houden per soort de verplichte kolommen bij elkaar.
  await db.schema
    .createTable('toewijzing')
    .addColumn('id', 'text', (kolom) => kolom.primaryKey().defaultTo(sql`gen_random_uuid()::text`))
    .addColumn('melding', 'text', (kolom) => kolom.notNull().references('melding.id'))
    .addColumn('consulent', 'text')
    .addColumn('tijdstip', 'timestamptz', (kolom) => kolom.notNull())
    .addColumn('soort', 'text', (kolom) => kolom.notNull())
    .addColumn('verdeelregel', 'text')
    .addColumn('verdeelregel_versie', 'integer')
    .addColumn('geen_consulent_reden', 'text')
    .addColumn('reden', 'text')
    .addColumn('toelichting', 'text')
    .addColumn('actor', 'text', (kolom) => kolom.notNull())
    .addCheckConstraint('toewijzing_soort_geldig', sql`soort in ('verdeelregel', 'herverdelen', 'overdragen')`)
    .addCheckConstraint(
      'toewijzing_verdeelregel_compleet',
      sql`soort <> 'verdeelregel' or (verdeelregel is not null and verdeelregel_versie is not null
        and (consulent is null) = (geen_consulent_reden is not null))`,
    )
    .addCheckConstraint(
      'toewijzing_geen_consulent_reden_geldig',
      sql`geen_consulent_reden in ('wijk onbekend', 'niemand beschikbaar')`,
    )
    .addCheckConstraint(
      'toewijzing_hand_compleet',
      sql`soort = 'verdeelregel' or (consulent is not null and reden is not null)`,
    )
    .execute();
  await db.schema.createIndex('toewijzing_melding').on('toewijzing').column('melding').execute();
  await db.schema.createIndex('toewijzing_consulent').on('toewijzing').columns(['consulent', 'tijdstip']).execute();

  // Een signaal voor de teamleiders van het team; alleen het ID van de melding, geen inhoud (GC-041).
  await db.schema
    .createTable('signaal')
    .addColumn('id', 'text', (kolom) => kolom.primaryKey().defaultTo(sql`gen_random_uuid()::text`))
    .addColumn('melding', 'text', (kolom) => kolom.notNull().references('melding.id'))
    .addColumn('team', 'text', (kolom) => kolom.notNull().references('team.id'))
    .addColumn('reden', 'text', (kolom) => kolom.notNull())
    .addColumn('tijdstip', 'timestamptz', (kolom) => kolom.notNull())
    .addCheckConstraint('signaal_reden_geldig', sql`reden in ('wijk onbekend', 'niemand beschikbaar')`)
    .execute();
  await db.schema.createIndex('signaal_team').on('signaal').column('team').execute();

  await grants.execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('signaal').execute();
  await db.schema.dropTable('toewijzing').execute();
  await db.schema.dropTable('afwezigheid').execute();
  await db.schema.dropTable('verdeelregel_wijk').execute();
  await db.schema.dropTable('verdeelregel').execute();
  await db.schema.alterTable('melding').dropColumn('wijkcode').execute();
}
