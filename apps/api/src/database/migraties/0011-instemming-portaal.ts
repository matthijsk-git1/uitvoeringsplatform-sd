import { type Kysely, sql } from 'kysely';

// Instemming met berichten via het portaal (ADR-0028; B-007 art. 2:8; besluiten-briefing-d.md punt 18).
// Een bestuursorgaan mag alleen elektronisch verzenden als de geadresseerde uitdrukkelijk heeft laten
// weten zo bereikbaar te zijn. De inwoner geeft die instemming bij het melden, voor zichzelf. Er wordt
// alleen aan toegevoegd: intrekken is later een nieuwe rij [Q], en koppelen werkt personen niet bij
// (ADR-0024 P4).
const grants = sql`
  DO $$
  DECLARE
    rol text := 'app_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('GRANT SELECT, INSERT ON instemming_portaal TO %I', rol);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('instemming_portaal')
    .addColumn('id', 'text', (kolom) => kolom.primaryKey().defaultTo(sql`gen_random_uuid()::text`))
    .addColumn('persoon', 'text', (kolom) => kolom.notNull().references('persoon.id'))
    .addColumn('tijdstip', 'timestamptz', (kolom) => kolom.notNull())
    // Waar de inwoner instemde; nu alleen bij het melden in het portaal.
    .addColumn('herkomst', 'text', (kolom) => kolom.notNull())
    .addCheckConstraint('instemming_portaal_herkomst_geldig', sql`herkomst in ('melden in het portaal')`)
    .execute();
  await db.schema.createIndex('instemming_portaal_persoon').on('instemming_portaal').column('persoon').execute();
  await grants.execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('instemming_portaal').execute();
}
