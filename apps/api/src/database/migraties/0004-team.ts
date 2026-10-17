import { type Kysely, sql } from 'kysely';

// Teams (ADR-0020; besluiten-teamleider T1 t/m T3). Een team hoort bij één gemeente en staat in
// haar database. Een lidmaatschap heeft een rol in het team; iemand kan beide rollen hebben.
// Elke melding ligt bij precies één team; bestaande meldingen gaan naar het standaardteam.
// De app-rol mag teams alleen lezen: beheer van teams bestaat nog niet, testgegevens zet de
// beheerrol klaar (ADR-0012).
const grants = sql`
  DO $$
  DECLARE
    rol text := 'app_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('GRANT SELECT ON team, teamlid TO %I', rol);
  END
  $$`;

export const STANDAARDTEAM = 'standaard';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('team')
    .addColumn('id', 'text', (kolom) => kolom.primaryKey())
    .addColumn('naam', 'text', (kolom) => kolom.notNull())
    .execute();

  await db.schema
    .createTable('teamlid')
    .addColumn('team', 'text', (kolom) => kolom.notNull().references('team.id'))
    .addColumn('medewerker', 'text', (kolom) => kolom.notNull())
    .addColumn('rol', 'text', (kolom) => kolom.notNull())
    .addPrimaryKeyConstraint('teamlid_pk', ['team', 'medewerker', 'rol'])
    .addCheckConstraint('teamlid_rol_geldig', sql`rol in ('consulent', 'teamleider')`)
    .execute();
  await db.schema.createIndex('teamlid_medewerker').on('teamlid').column('medewerker').execute();

  await db.insertInto('team').values({ id: STANDAARDTEAM, naam: 'Standaardteam' }).execute();

  await db.schema.alterTable('melding').addColumn('team', 'text').execute();
  await db.updateTable('melding').set({ team: STANDAARDTEAM }).execute();
  await db.schema
    .alterTable('melding')
    .alterColumn('team', (kolom) => kolom.setNotNull())
    .execute();
  await db.schema.alterTable('melding').addForeignKeyConstraint('melding_team_fk', ['team'], 'team', ['id']).execute();
  await db.schema.createIndex('melding_team').on('melding').column('team').execute();

  await grants.execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('melding').dropColumn('team').execute();
  await db.schema.dropTable('teamlid').execute();
  await db.schema.dropTable('team').execute();
}
