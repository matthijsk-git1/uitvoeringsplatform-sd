import { type Kysely, sql } from 'kysely';

// De audit per domein (ADR-0050, optie 1B en 2A; akkoord van Matthijs op 2026-12-24; AUD-105). De rol inkomen_<gemeente> ziet alleen de
// auditregels van Inkomen, en elke andere rol ziet die juist niet. Zo laat ook een vergeten filter in code van de Wmo of Jeugd niet zien dat
// iemand een inkomenszaak heeft.
//
// - Een regel is van Inkomen als het objecttype begint met `inkomen`, zoals die van Jeugd met `jeugd` beginnen. Een nieuw objecttype van
//   Inkomen valt er dus vanzelf onder.
// - Toevoegen mag elke rol die dat al mocht, ook een regel van een ander domein.
// - De regel geldt niet voor de beheerrol: die is superuser. Back-up en herstel zien dus alles, en de triggers van de geschiedenis
//   (migratie 0026 en 0065) schrijven zoals altijd.
// - De regel kijkt naar de naam van de rol en noemt haar niet als rol. Een back-up is daardoor ook terug te zetten waar de rol nog ontbreekt.
// - De rol krijgt hier alleen de audit. Elke tabel volgt met de stap die haar nodig heeft, met een test per tabel.
//
// Up weigert als de rol ontbreekt, zoals 0027: draai dan eerst het commando `rollen`. Herhaalbaar en zonder eigen transactie (LES-0014).

const OP = [
  `drop policy if exists audit_lezen_per_domein on audit`,
  `create policy audit_lezen_per_domein on audit for select using (
     (objecttype like 'inkomen%')
       = (current_user = 'inkomen_' || substring(current_database() from '^gemeente_(.+)$')))`,
  `drop policy if exists audit_toevoegen on audit`,
  `create policy audit_toevoegen on audit for insert with check (true)`,
  `alter table audit enable row level security`,
];

const grants = sql`
  DO $$
  DECLARE
    inkomen text := 'inkomen_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = inkomen) THEN
      RAISE EXCEPTION 'rol % ontbreekt: draai eerst het commando "rollen --voer-uit" van de API (ADR-0050)', inkomen;
    END IF;
    EXECUTE format('GRANT SELECT, INSERT ON audit TO %I', inkomen);
    EXECUTE format('GRANT USAGE ON SEQUENCE audit_id_seq TO %I', inkomen);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await grants.execute(db);
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of OP) await sql.raw(opdracht).execute(db);
}

// Terug kan alleen zolang er geen regels van Inkomen zijn: daarna zouden de Wmo en Jeugd ze zien.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    DO $$
    DECLARE
      inkomen text := 'inkomen_' || substring(current_database() from '^gemeente_(.+)$');
    BEGIN
      IF EXISTS (SELECT FROM audit WHERE objecttype LIKE 'inkomen%') THEN
        RAISE EXCEPTION 'de audit bevat regels van Inkomen; de scheiding per domein gaat niet meer weg (ADR-0050)';
      END IF;
      ALTER TABLE audit DISABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS audit_lezen_per_domein ON audit;
      DROP POLICY IF EXISTS audit_toevoegen ON audit;
      IF EXISTS (SELECT FROM pg_roles WHERE rolname = inkomen) THEN
        EXECUTE format('REVOKE ALL ON audit FROM %I', inkomen);
        EXECUTE format('REVOKE ALL ON SEQUENCE audit_id_seq FROM %I', inkomen);
      END IF;
    END
    $$`.execute(db);
}
