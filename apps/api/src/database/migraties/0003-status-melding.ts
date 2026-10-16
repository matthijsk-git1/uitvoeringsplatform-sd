import { type Kysely, sql } from 'kysely';

// Status van een melding (R-004): nieuw, in behandeling of afgerond. Bestaande meldingen worden
// nieuw. De app-rol had al UPDATE op melding (0001); er komen geen rechten bij.

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('melding')
    .addColumn('status', 'text', (kolom) => kolom.notNull().defaultTo('nieuw'))
    .execute();
  await db.schema
    .alterTable('melding')
    .addCheckConstraint('melding_status_geldig', sql`status in ('nieuw', 'in behandeling', 'afgerond')`)
    .execute();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('melding').dropConstraint('melding_status_geldig').execute();
  await db.schema.alterTable('melding').dropColumn('status').execute();
}
