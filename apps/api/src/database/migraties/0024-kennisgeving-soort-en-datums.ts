import { type Kysely, sql } from 'kysely';

// De kennisgeving vanaf 2027-01-01 noemt per soort bericht wat het is, wat het betekent en de termijn (B-007 art. 2:10
// lid 2; besluit 15, optie b, Matthijs 2026-12-05; ADR-0031, aanvulling 2026-12-05). De kennisgever moet daarvoor de
// soort en twee datums van een bericht lezen, niet de rest van de inhoud (dreigingsmodel KG2).
// - Twee kolommen op `bericht`: `onderzoek_tot` en `plan_tot`, het einde van het onderzoek en van de plangelegenheid
//   uit de momentopname van een ontvangstbevestiging (R-008; art. 2:25: niet opnieuw berekend). Een nieuw bericht
//   krijgt ze bij het ontstaan (`zaak-opslag.ts`); een bestaand bericht uit `inhoud`. Bij een andere soort leeg.
// - Een check houdt soort en datums bij elkaar.
// - De rol kennisgever_<gemeente> leest daarnaast `soort`, `onderzoek_tot` en `plan_tot`. De app-rol heeft al SELECT
//   en INSERT op de hele tabel (0016).
//
// Herhaalbaar, zoals 0019, 0022 en 0023: `if not exists`, alleen lege datums vullen, de check eerst weg en dan
// opnieuw. Zo slaagt up ook op een database die net uit een back-up is teruggezet, van vóór of van na deze migratie
// (LES-0014). Een bericht van soort `voorkeur opnieuw instellen` dat het herstel daarna maakt (KG9), heeft geen
// datums en past in de check. Geen eigen transactie.
//
// Heeft een ontvangstbevestiging na het vullen nog geen datums (een inhoud zonder `onderzoek.einddatum` of
// `persoonlijkPlan.totEnMet`), dan weigert up, zonder ID's te noemen, zoals 0022 en 0023.

const VUL = sql`
  update bericht
  set onderzoek_tot = coalesce(onderzoek_tot, (inhoud -> 'onderzoek' ->> 'einddatum')::date),
      plan_tot = coalesce(plan_tot, (inhoud -> 'persoonlijkPlan' ->> 'totEnMet')::date)
  where soort = 'ontvangstbevestiging' and (onderzoek_tot is null or plan_tot is null)`;

const GEEN_LEGE_DATUMS = sql`
  DO $$
  DECLARE
    aantal bigint;
  BEGIN
    SELECT count(*) INTO aantal FROM bericht
      WHERE soort = 'ontvangstbevestiging' AND (onderzoek_tot IS NULL OR plan_tot IS NULL);
    IF aantal > 0 THEN
      RAISE EXCEPTION 'bericht: % ontvangstbevestiging(en) zonder het einde van het onderzoek of van de '
        'plangelegenheid in de inhoud. Lokaal: gooi de database weg met pnpm infra:down. Een herstel: kies een andere '
        'back-up', aantal;
    END IF;
  END
  $$`;

const DATUMS_BIJ_SOORT = sql`(soort = 'ontvangstbevestiging' and onderzoek_tot is not null and plan_tot is not null)
  or (soort <> 'ontvangstbevestiging' and onderzoek_tot is null and plan_tot is null)`;

const grants = sql`
  DO $$
  DECLARE
    kennisgever text := 'kennisgever_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('GRANT SELECT (soort, onderzoek_tot, plan_tot) ON bericht TO %I', kennisgever);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await sql`alter table bericht add column if not exists onderzoek_tot date`.execute(db);
  await sql`alter table bericht add column if not exists plan_tot date`.execute(db);
  await VUL.execute(db);
  await GEEN_LEGE_DATUMS.execute(db);
  await sql`alter table bericht drop constraint if exists bericht_datums_bij_soort`.execute(db);
  await db.schema.alterTable('bericht').addCheckConstraint('bericht_datums_bij_soort', DATUMS_BIJ_SOORT).execute();
  await grants.execute(db);
}

// Terug naar 0023: de rechten, de check en de kolommen gaan weg. Er gaat geen gegeven verloren: de datums staan ook in
// `inhoud`.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    DO $$
    DECLARE
      kennisgever text := 'kennisgever_' || substring(current_database() from '^gemeente_(.+)$');
    BEGIN
      -- Alleen als de kolommen er nog zijn: zo mag down twee keer.
      IF EXISTS (SELECT FROM information_schema.columns
                 WHERE table_schema = current_schema() AND table_name = 'bericht' AND column_name = 'onderzoek_tot') THEN
        EXECUTE format('REVOKE SELECT (soort, onderzoek_tot, plan_tot) ON bericht FROM %I', kennisgever);
      END IF;
    END
    $$`.execute(db);
  await sql`alter table bericht drop constraint if exists bericht_datums_bij_soort`.execute(db);
  await sql`alter table bericht drop column if exists plan_tot`.execute(db);
  await sql`alter table bericht drop column if exists onderzoek_tot`.execute(db);
}
