import { type Kysely, sql } from 'kysely';

// De beschikking als bericht (R-030, R-021; ADR-0031 en ADR-0037, aanvullingen 2026-12-10). Een besluit werkt pas na
// bekendmaking (B-007 art. 3:40, 3:41 lid 1); stemde de cliënt in met berichten via het portaal (art. 2:8), dan is het
// bericht de bekendmaking (art. 2:19 onder b), met een kennisgeving (art. 2:10).
// - Een nieuwe soort `beschikking` in `bericht_soort_geldig`.
// - Een kolom `bezwaar_tot`: de laatste dag van de bezwaartermijn uit de momentopname ([A], R-030; art. 6:7 en 6:8
//   lid 1), voor de kennisgeving vanaf 2027-01-01 (art. 2:10 lid 2). Een check houdt soort en datum bij elkaar.
//   De checks van 0024, 0025 en 0030 blijven gelden: bij deze soort geen datums van de melding, geen verslag en geen
//   einde van de beslistermijn.
// - Een unieke index op de melding voor deze soort: hoogstens één beschikking als bericht per melding (PL2: één
//   aanvraag per melding, één beschikking per aanvraag).
// - De rol kennisgever_<gemeente> leest daarnaast `bezwaar_tot`; niet `inhoud` of `melding` (dreigingsmodel KG2).
//   De app-rol heeft al SELECT en INSERT op de hele tabel (0016).
//
// Up vult de datum van een bericht dat er al is maar zijn kolom kwijt is (na down en weer up) uit de momentopname in
// `inhoud`, zoals 0030. Ontbreekt ze ook daar, dan weigert de check.
//
// Herhaalbaar, zoals 0030: `if not exists`, en elke check eerst weg en dan opnieuw. Zo slaagt up ook op een database
// die net uit een back-up is teruggezet, van vóór of van na deze migratie (LES-0014). Geen eigen transactie.

const VUL = sql`
  update bericht
  set bezwaar_tot = coalesce(bezwaar_tot, (inhoud ->> 'bezwaarTot')::date)
  where soort = 'beschikking' and bezwaar_tot is null`;

const SOORTEN = sql`soort in ('ontvangstbevestiging', 'voorkeur opnieuw instellen', 'verslag',
  'ontvangstbevestiging aanvraag', 'beschikking')`;

const BEZWAAR_BIJ_SOORT = sql`(soort = 'beschikking' and bezwaar_tot is not null and melding is not null)
  or (soort <> 'beschikking' and bezwaar_tot is null)`;

const grants = sql`
  DO $$
  DECLARE
    kennisgever text := 'kennisgever_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('GRANT SELECT (bezwaar_tot) ON bericht TO %I', kennisgever);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await sql`alter table bericht add column if not exists bezwaar_tot date`.execute(db);

  await sql`alter table bericht drop constraint if exists bericht_soort_geldig`.execute(db);
  await db.schema.alterTable('bericht').addCheckConstraint('bericht_soort_geldig', SOORTEN).execute();
  // Pas na de nieuwe check op de soort, zoals 0030: na down staat er een check zonder deze soort (not valid).
  await VUL.execute(db);

  await sql`alter table bericht drop constraint if exists bericht_bezwaar_bij_soort`.execute(db);
  await db.schema.alterTable('bericht').addCheckConstraint('bericht_bezwaar_bij_soort', BEZWAAR_BIJ_SOORT).execute();

  await sql`create unique index if not exists bericht_beschikking_per_melding
    on bericht (melding) where soort = 'beschikking'`.execute(db);

  await grants.execute(db);
}

// Terug naar 0030. Berichten blijven staan (alleen toevoegen); daarom `not valid` op de check van de soort, zoals
// 0030. De datum staat ook in `inhoud`.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    DO $$
    DECLARE
      kennisgever text := 'kennisgever_' || substring(current_database() from '^gemeente_(.+)$');
    BEGIN
      -- Alleen als de kolom er nog is: zo mag down twee keer.
      IF EXISTS (SELECT FROM information_schema.columns
                 WHERE table_schema = current_schema() AND table_name = 'bericht' AND column_name = 'bezwaar_tot') THEN
        EXECUTE format('REVOKE SELECT (bezwaar_tot) ON bericht FROM %I', kennisgever);
      END IF;
    END
    $$`.execute(db);
  await sql`drop index if exists bericht_beschikking_per_melding`.execute(db);
  await sql`alter table bericht drop constraint if exists bericht_bezwaar_bij_soort`.execute(db);
  await sql`alter table bericht drop column if exists bezwaar_tot`.execute(db);
  await sql`alter table bericht drop constraint if exists bericht_soort_geldig`.execute(db);
  await sql`alter table bericht add constraint bericht_soort_geldig
    check (soort in ('ontvangstbevestiging', 'voorkeur opnieuw instellen', 'verslag',
      'ontvangstbevestiging aanvraag')) not valid`.execute(db);
}
