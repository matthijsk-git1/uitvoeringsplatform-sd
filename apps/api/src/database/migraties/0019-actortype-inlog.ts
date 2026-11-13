import { type Kysely, sql } from 'kysely';

// Het actortype `inlog` (ADR-0025, aanvulling 2026-11-12; issue #133, punt 6). Is een inwoner nog geen persoon in de
// gemeente, dan is er geen persoons-ID. De actor is dan het interne ID van de inlog (`sub` uit het token). Tot nu toe
// kreeg zo'n regel actortype `persoon`; voortaan `inlog`.
//
// Alleen de check wordt wijder. Geen UPDATE of DELETE op de audit, ook niet om oudere regels recht te zetten
// (append-only, .claude/rules/security.md, LES-0009). Regels van vóór deze migratie zijn dus gemengd: bij actortype
// `persoon` kan de actor het ID van een inlog zijn.
//
// Eerst weg, dan opnieuw: zo slaagt up ook als de check `inlog` al kent, na `scripts/cluster/herstel.sh` met een
// back-up van vóór deze migratie (dat script maakt de check dan zelf wijder).

const MET_INLOG = sql`actortype in ('medewerker', 'persoon', 'systeem', 'beheer', 'inlog')`;
const ZONDER_INLOG = sql`actortype in ('medewerker', 'persoon', 'systeem', 'beheer')`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('audit').dropConstraint('audit_actortype_geldig').execute();
  await db.schema.alterTable('audit').addCheckConstraint('audit_actortype_geldig', MET_INLOG).execute();
}

// Terug naar de check van migratie 0006. Regels met `inlog` blijven staan: geen UPDATE of DELETE. Daarom `not valid`:
// postgres toetst dan alleen nieuwe regels, niet wat er al staat.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('audit').dropConstraint('audit_actortype_geldig').execute();
  await sql`alter table audit add constraint audit_actortype_geldig check (${ZONDER_INLOG}) not valid`.execute(db);
}
