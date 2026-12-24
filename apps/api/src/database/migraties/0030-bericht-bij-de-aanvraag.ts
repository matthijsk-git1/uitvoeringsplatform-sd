import { type Kysely, sql } from 'kysely';

// De ontvangstbevestiging van een aanvraag als bericht (R-025, R-021; ADR-0031 en ADR-0037, aanvullingen 2026-12-10).
// De ontvangst van een aanvraag wordt bevestigd (B-007 art. 2:17 lid 1 en 2); stemde de cliënt in met berichten via
// het portaal (art. 2:8), dan ontstaat de bevestiging ook als bericht, met een kennisgeving (art. 2:10).
// - Een nieuwe soort `ontvangstbevestiging aanvraag` in `bericht_soort_geldig`.
// - Een kolom `beslissing_tot`: het einde van de beslistermijn uit de momentopname (R-026; art. 2:25: niet opnieuw
//   berekend), voor de kennisgeving vanaf 2027-01-01 (art. 2:10 lid 2). Een check houdt soort en datum bij elkaar.
//   De checks van 0024 en 0025 blijven gelden: bij deze soort geen datums van de melding en geen verslag.
// - De rol kennisgever_<gemeente> leest daarnaast `beslissing_tot`; niet `inhoud` of `melding` (dreigingsmodel KG2).
//   De app-rol heeft al SELECT en INSERT op de hele tabel (0016).
//
// Up vult de datum van een bericht dat er al is maar zijn kolom kwijt is (na down en weer up) uit de momentopname in
// `inhoud`, zoals 0024 en 0025. Ontbreekt ze ook daar, dan weigert de check.
//
// Herhaalbaar, zoals 0024 en 0025: `if not exists`, en elke check eerst weg en dan opnieuw. Zo slaagt up ook op een
// database die net uit een back-up is teruggezet, van vóór of van na deze migratie (LES-0014). Geen eigen transactie.

const VUL = sql`
  update bericht
  set beslissing_tot = coalesce(beslissing_tot, (inhoud -> 'beslistermijn' ->> 'einddatum')::date)
  where soort = 'ontvangstbevestiging aanvraag' and beslissing_tot is null`;

const SOORTEN = sql`soort in ('ontvangstbevestiging', 'voorkeur opnieuw instellen', 'verslag',
  'ontvangstbevestiging aanvraag')`;

const BESLISSING_BIJ_SOORT = sql`(soort = 'ontvangstbevestiging aanvraag' and beslissing_tot is not null
    and melding is not null)
  or (soort <> 'ontvangstbevestiging aanvraag' and beslissing_tot is null)`;

const grants = sql`
  DO $$
  DECLARE
    kennisgever text := 'kennisgever_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('GRANT SELECT (beslissing_tot) ON bericht TO %I', kennisgever);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await sql`alter table bericht add column if not exists beslissing_tot date`.execute(db);

  await sql`alter table bericht drop constraint if exists bericht_soort_geldig`.execute(db);
  await db.schema.alterTable('bericht').addCheckConstraint('bericht_soort_geldig', SOORTEN).execute();
  // Pas na de nieuwe check op de soort, zoals 0025: na down staat er een check zonder deze soort (not valid).
  await VUL.execute(db);

  await sql`alter table bericht drop constraint if exists bericht_beslissing_bij_soort`.execute(db);
  await db.schema
    .alterTable('bericht')
    .addCheckConstraint('bericht_beslissing_bij_soort', BESLISSING_BIJ_SOORT)
    .execute();

  await grants.execute(db);
}

// Terug naar 0029. Berichten blijven staan (alleen toevoegen); daarom `not valid` op de check van de soort, zoals 0021
// en 0025. De datum staat ook in `inhoud`.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    DO $$
    DECLARE
      kennisgever text := 'kennisgever_' || substring(current_database() from '^gemeente_(.+)$');
    BEGIN
      -- Alleen als de kolom er nog is: zo mag down twee keer.
      IF EXISTS (SELECT FROM information_schema.columns
                 WHERE table_schema = current_schema() AND table_name = 'bericht' AND column_name = 'beslissing_tot') THEN
        EXECUTE format('REVOKE SELECT (beslissing_tot) ON bericht FROM %I', kennisgever);
      END IF;
    END
    $$`.execute(db);
  await sql`alter table bericht drop constraint if exists bericht_beslissing_bij_soort`.execute(db);
  await sql`alter table bericht drop column if exists beslissing_tot`.execute(db);
  await sql`alter table bericht drop constraint if exists bericht_soort_geldig`.execute(db);
  await sql`alter table bericht add constraint bericht_soort_geldig
    check (soort in ('ontvangstbevestiging', 'voorkeur opnieuw instellen', 'verslag')) not valid`.execute(db);
}
