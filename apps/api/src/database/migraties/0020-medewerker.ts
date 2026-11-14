import { type Kysely, sql } from 'kysely';

// Medewerkers met een weergavenaam (ADR-0034). Het ID is het interne ID uit het token (`sub`), zoals in
// `teamlid.medewerker` en `melding.toegewezen_aan`; de weergavenaam is alleen voor een scherm, zodat een teamleider
// een collega op naam kan kiezen. Geen gebruikersnaam of e-mail (B-020 art. 5 lid 1 onder c). De app-rol mag de
// tabel alleen lezen: vullen doen de testgegevens, `scripts/lokaal.sh` en de beheerrol, zoals bij teams (ADR-0012,
// ADR-0020).
//
// Geen foreign key, in geen van beide richtingen:
// - naar `teamlid` kan niet: `teamlid.medewerker` is niet uniek (iemand is lid van meer teams, met meer rollen);
// - van `teamlid` (of `melding.toegewezen_aan`) hierheen zou van elk lid een naam eisen en een bestaande tabel
//   wijzigen. Een nieuwe foreign key tussen een nieuwe en een bestaande tabel breekt ook het herstel uit een back-up
//   van vóór deze migratie (LES-0014). Een lid zonder naam krijgt in `GET /mijn-teams` de naam null.
//
// Up slaagt ook als de tabel er al is (LES-0014): na een herstel uit een back-up van vóór deze migratie blijft de
// tabel staan (pg_restore --clean ruimt alleen op wat in de back-up staat), terwijl de migratietabel uit de back-up
// zegt dat deze migratie nog moet draaien.

/** Hoogstens zoveel tekens; ruim voor een voor- en achternaam, en klein genoeg voor een keuzelijst. */
export const WEERGAVENAAM_MAX = 200;

const grants = sql`
  DO $$
  DECLARE
    rol text := 'app_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('GRANT SELECT ON medewerker TO %I', rol);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('medewerker')
    .ifNotExists()
    .addColumn('id', 'text', (kolom) => kolom.primaryKey())
    .addColumn('weergavenaam', 'text', (kolom) => kolom.notNull())
    .addCheckConstraint('medewerker_id_geldig', sql`char_length(id) between 1 and 255`)
    .addCheckConstraint(
      'medewerker_weergavenaam_geldig',
      sql`char_length(btrim(weergavenaam)) >= 1 and char_length(weergavenaam) <= ${sql.lit(WEERGAVENAAM_MAX)}`,
    )
    .execute();

  await grants.execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('medewerker').ifExists().execute();
}
