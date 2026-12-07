import { type Kysely, sql } from 'kysely';

// Wie zag mijn gegevens (R-024; ADR-0036, optie A): de API leidt de raadplegingen van een inwoner af uit de audit, met
// een zoektocht op objecttype en object per soort object (persoon, melding, verslag, document, ...). Zonder index is
// dat bij elke opvraging een volledige scan van de audit (Z8 in docs/dreigingsmodel/portaal.md).
//
// Alleen een index: geen kolom, geen check, de auditregels veranderen niet (LES-0014). `if not exists` en geen eigen
// transactie, zodat up ook slaagt op een database die net uit een back-up is teruggezet, van vóór of van na deze
// migratie.

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await sql`create index if not exists audit_object on audit (objecttype, object_id)`.execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await sql`drop index if exists audit_object`.execute(db);
}
