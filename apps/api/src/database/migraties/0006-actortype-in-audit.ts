import { type Kysely, sql } from 'kysely';

// Wat voor actor een auditregel heeft (ADR-0025, optie 3A): medewerker, persoon, systeem of beheer.
// Bestaande regels krijgen `medewerker`; tot nu toe schreef de API alleen regels van medewerkers, en
// van de regels van de beheerscripts laten `actor` en `doel` zien dat het beheer was (ADR-0025,
// gevolgen). Daarna is de standaardwaarde `beheer`: de API geeft het actortype altijd mee, en de
// beheerscripts noemen de kolom niet, zodat ze ook een back-up van vóór deze migratie kunnen
// herstellen (`scripts/cluster/herstel.sh` schrijft dan in het schema van de back-up).

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('audit')
    .addColumn('actortype', 'text', (kolom) => kolom.notNull().defaultTo('medewerker'))
    .execute();
  await db.schema
    .alterTable('audit')
    .alterColumn('actortype', (kolom) => kolom.setDefault('beheer'))
    .execute();
  await db.schema
    .alterTable('audit')
    .addCheckConstraint('audit_actortype_geldig', sql`actortype in ('medewerker', 'persoon', 'systeem', 'beheer')`)
    .execute();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('audit').dropColumn('actortype').execute();
}
