import { type Kysely, sql } from 'kysely';

// Na een herstel uit een back-up: geen e-mail tot de inwoner de voorkeur opnieuw instelt (R-021; ADR-0031,
// aanvulling 2026-11-14; dreigingsmodel kennisgeving KG9).
// - `kennisgeving_opnieuw_instellen`: een markering per persoon, gezet door het herstel als beheerrol, met de
//   laatste voorkeur op dat moment (de voorkeur uit de back-up) en het bericht dat het de inwoner vraagt. De
//   markering geldt zolang die voorkeur nog de laatste is; een nieuwe voorkeur heft hem op. Alleen toevoegen.
// - Een bericht van de soort `voorkeur opnieuw instellen` hoort bij geen melding: `bericht.melding` mag leeg zijn,
//   alleen niet bij een ontvangstbevestiging.
// - De kennisgever legt `niet verstuurd` vast met de reden `opnieuw instellen`.
//
// De checks gaan eerst weg en komen dan opnieuw, zoals 0019. Zo slaagt up ook op een database die net uit een
// back-up is teruggezet (ADR-0012, aanvulling 2026-11-14).
//
// Rechten: de app-rol leest de markering (GET /portaal/kennisgeving); de rol kennisgever_<gemeente> leest alleen
// persoon en voorkeur. Toevoegen doet alleen de beheerrol, de eigenaar.
const grants = sql`
  DO $$
  DECLARE
    gemeente text := substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('GRANT SELECT ON kennisgeving_opnieuw_instellen TO %I', 'app_' || gemeente);
    EXECUTE format('GRANT SELECT (persoon, voorkeur) ON kennisgeving_opnieuw_instellen TO %I', 'kennisgever_' || gemeente);
  END
  $$`;

const SOORTEN = sql`soort in ('ontvangstbevestiging', 'voorkeur opnieuw instellen')`;
const UITKOMST = sql`(uitkomst = 'verstuurd' and reden is null and voorkeur is not null)
  or (uitkomst = 'mislukt' and reden = 'mailserver' and voorkeur is not null)
  or (uitkomst = 'niet verstuurd' and reden in ('geen adres', 'afgemeld', 'opnieuw instellen'))`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('bericht')
    .alterColumn('melding', (kolom) => kolom.dropNotNull())
    .execute();
  await db.schema.alterTable('bericht').dropConstraint('bericht_soort_geldig').execute();
  await db.schema.alterTable('bericht').addCheckConstraint('bericht_soort_geldig', SOORTEN).execute();
  await db.schema
    .alterTable('bericht')
    .addCheckConstraint('bericht_melding_bij_bevestiging', sql`soort <> 'ontvangstbevestiging' or melding is not null`)
    .execute();

  await db.schema
    .alterTable('kennisgevingverzending')
    .dropConstraint('kennisgevingverzending_uitkomst_geldig')
    .execute();
  await db.schema
    .alterTable('kennisgevingverzending')
    .addCheckConstraint('kennisgevingverzending_uitkomst_geldig', UITKOMST)
    .execute();

  await db.schema
    .createTable('kennisgeving_opnieuw_instellen')
    .addColumn('id', 'text', (kolom) => kolom.primaryKey().defaultTo(sql`gen_random_uuid()::text`))
    .addColumn('persoon', 'text', (kolom) => kolom.notNull().references('persoon.id'))
    .addColumn('voorkeur', 'text', (kolom) => kolom.references('kennisgevingvoorkeur.id'))
    .addColumn('bericht', 'text', (kolom) => kolom.notNull().references('bericht.id'))
    .addColumn('tijdstip', 'timestamptz', (kolom) => kolom.notNull())
    .execute();
  await db.schema
    .createIndex('kennisgeving_opnieuw_instellen_persoon')
    .on('kennisgeving_opnieuw_instellen')
    .column('persoon')
    .execute();

  await grants.execute(db);
}

// Terug naar 0019. Berichten en pogingen blijven staan: geen DELETE (append-only). Daarom `not valid` op de checks.
// Staat er een bericht zonder melding, dan faalt `set not null`, en blijft alles zoals het was.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('kennisgeving_opnieuw_instellen').execute();
  await db.schema
    .alterTable('kennisgevingverzending')
    .dropConstraint('kennisgevingverzending_uitkomst_geldig')
    .execute();
  await sql`alter table kennisgevingverzending add constraint kennisgevingverzending_uitkomst_geldig check (
    (uitkomst = 'verstuurd' and reden is null and voorkeur is not null)
    or (uitkomst = 'mislukt' and reden = 'mailserver' and voorkeur is not null)
    or (uitkomst = 'niet verstuurd' and reden in ('geen adres', 'afgemeld'))) not valid`.execute(db);
  await db.schema.alterTable('bericht').dropConstraint('bericht_melding_bij_bevestiging').execute();
  await db.schema.alterTable('bericht').dropConstraint('bericht_soort_geldig').execute();
  await sql`alter table bericht add constraint bericht_soort_geldig check (soort in ('ontvangstbevestiging')) not valid`.execute(
    db,
  );
  await db.schema
    .alterTable('bericht')
    .alterColumn('melding', (kolom) => kolom.setNotNull())
    .execute();
}
