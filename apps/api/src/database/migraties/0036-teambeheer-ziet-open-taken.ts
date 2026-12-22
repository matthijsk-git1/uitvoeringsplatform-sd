import { type Kysely, sql } from 'kysely';

// Lidmaatschap beëindigen telt een afgeronde melding met een open taak mee (R-023, BH8; ADR-0038, optie 6A en
// aanvulling 2026-12-20). Sinds de taak `retourbericht` kan een afgeronde melding nog werk zijn: de taak hoort bij de
// consulent aan wie de melding is toegewezen. Om dat te tellen leest teambeheer_<gemeente>:
// - van een taak alleen het ID, de melding en de soort: of er een taak bij de melding is. Geen persoon, kandidaat,
//   correctieverzoek, bericht of aanleiding;
// - van een taakafhandeling alleen de taak: of ze is afgehandeld. Niet door wie, wanneer of met welke reden.
// Niets toevoegen, wijzigen of verwijderen.
//
// Up weigert als de rol ontbreekt, zoals 0027. Up mag nog eens draaien; grants geven is idempotent (LES-0014).
const grants = sql`
  DO $$
  DECLARE
    teambeheer text := 'teambeheer_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = teambeheer) THEN
      RAISE EXCEPTION 'rol % ontbreekt: het init-script van postgres maakt hem bij een leeg volume (pnpm infra:down)',
        teambeheer;
    END IF;
    EXECUTE format('GRANT SELECT (id, melding, soort) ON taak TO %I', teambeheer);
    EXECUTE format('GRANT SELECT (taak) ON taakafhandeling TO %I', teambeheer);
  END
  $$`;

const intrekken = sql`
  DO $$
  DECLARE
    teambeheer text := 'teambeheer_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = teambeheer) THEN
      EXECUTE format('REVOKE ALL (id, melding, soort) ON taak FROM %I', teambeheer);
      EXECUTE format('REVOKE ALL (taak) ON taakafhandeling FROM %I', teambeheer);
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
