import { type Kysely, sql } from 'kysely';

// Het contactmoment (R-019; R-VB2 en de besluiten voor de bouw in besluiten-briefing-b.md): geen melding,
// geen termijn. Alleen vaste velden, geen vrije tekst; de persoon alleen als de gemeente die al kent.
// `contactmomentmelding` legt vast dat een contactmoment achteraf al een melding was (GC-034), één keer.
// De app-rol voegt alleen toe. [Q] De bewaartermijn is nog niet bekend; er wordt niets verwijderd.
const grants = sql`
  DO $$
  DECLARE
    rol text := 'app_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('GRANT SELECT, INSERT ON contactmoment, contactmomentmelding TO %I', rol);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('contactmoment')
    .addColumn('id', 'text', (kolom) => kolom.primaryKey())
    .addColumn('kanaal', 'text', (kolom) => kolom.notNull())
    .addColumn('onderwerp', 'text', (kolom) => kolom.notNull())
    .addColumn('tijdstip', 'timestamptz', (kolom) => kolom.notNull())
    .addColumn('persoon', 'text', (kolom) => kolom.references('persoon.id'))
    .addColumn('vastgelegd_door', 'text', (kolom) => kolom.notNull())
    .addCheckConstraint('contactmoment_kanaal_geldig', sql`kanaal in ('telefoon', 'balie', 'e-mail')`)
    .addCheckConstraint('contactmoment_onderwerp_geldig', sql`onderwerp in ('algemene voorziening')`)
    .execute();

  await db.schema
    .createTable('contactmomentmelding')
    .addColumn('contactmoment', 'text', (kolom) => kolom.primaryKey().references('contactmoment.id'))
    .addColumn('melding', 'text', (kolom) => kolom.notNull().unique().references('melding.id'))
    .addColumn('geregistreerd_door', 'text', (kolom) => kolom.notNull())
    .addColumn('tijdstip', 'timestamptz', (kolom) => kolom.notNull())
    .execute();

  await grants.execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('contactmomentmelding').execute();
  await db.schema.dropTable('contactmoment').execute();
}
