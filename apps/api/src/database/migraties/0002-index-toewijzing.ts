import type { Kysely } from 'kysely';

// De werkvoorraad zoekt op toegewezen_aan (ADR-0015).

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema.createIndex('melding_toegewezen_aan').on('melding').column('toegewezen_aan').execute();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropIndex('melding_toegewezen_aan').execute();
}
