import { type Kysely, sql } from 'kysely';

// De rol teambeheer_<gemeente> voor de beheerroutes (R-023; ADR-0035, de databaserol, optie B; ADR-0012, aanvulling
// 2026-12-07). Zo blijft de app-rol `team`, `teamlid` en `medewerker` alleen lezen (T1 en T5 in `verdelen.md`), en
// kan een fout in een andere use case geen team wijzigen. Het init-script van postgres maakt de rol bij een leeg
// volume, met CONNECT op alleen de eigen database, zoals kennisgever_<gemeente> (migratie 0017).
//
// Wat de rol mag, en waarom:
// - lezen en wijzigen van `team`, `teamlid` en `medewerker`; de trigger van migratie 0026 schrijft bij elke wijziging
//   de geschiedenis en een auditregel met de beheerder als actor (`uitvoeringsplatform.actor` in de transactie);
// - de schrijffunctie van die trigger aanroepen (`teambeheer_schrijven`); de geschiedenis zelf niet;
// - van een melding alleen het ID, het team, de toewijzing en de status: of een consulent in een team nog werk heeft
//   dat niet is afgerond (R-023, BH8). Geen meldingsdatum, persoon, hulpvraag of verslag;
// - auditregels toevoegen: de weigeringen en het raadplegen schrijft de use case (ADR-0035).
// De lock op het team is een advisory lock (`verdeel-opslag.ts`); daar is geen grant voor nodig.
//
// Up weigert als de rol ontbreekt, zoals 0017: dan is het volume van vóór deze migratie (`pnpm infra:down`). Up mag
// nog eens draaien; grants geven is idempotent (LES-0014).
const grants = sql`
  DO $$
  DECLARE
    gemeente text := substring(current_database() from '^gemeente_(.+)$');
    teambeheer text := 'teambeheer_' || gemeente;
  BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = teambeheer) THEN
      RAISE EXCEPTION 'rol % ontbreekt: het init-script van postgres maakt hem bij een leeg volume (pnpm infra:down)',
        teambeheer;
    END IF;
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON team, teamlid, medewerker TO %I', teambeheer);
    EXECUTE format('GRANT SELECT (id, team, toegewezen_aan, status) ON melding TO %I', teambeheer);
    EXECUTE format('GRANT INSERT ON audit TO %I', teambeheer);
    EXECUTE format('GRANT USAGE ON SEQUENCE audit_id_seq TO %I', teambeheer);
    EXECUTE format('GRANT EXECUTE ON FUNCTION teambeheer_schrijven(text, text, text, text, text, jsonb) TO %I',
      teambeheer);
  END
  $$`;

const intrekken = sql`
  DO $$
  DECLARE
    teambeheer text := 'teambeheer_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = teambeheer) THEN
      EXECUTE format('REVOKE ALL ON team, teamlid, medewerker, melding, audit FROM %I', teambeheer);
      EXECUTE format('REVOKE ALL (id, team, toegewezen_aan, status) ON melding FROM %I', teambeheer);
      EXECUTE format('REVOKE ALL ON SEQUENCE audit_id_seq FROM %I', teambeheer);
      EXECUTE format('REVOKE ALL ON FUNCTION teambeheer_schrijven(text, text, text, text, text, jsonb) FROM %I',
        teambeheer);
    END IF;
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await grants.execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await intrekken.execute(db);
}
