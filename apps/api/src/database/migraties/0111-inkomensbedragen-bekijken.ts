import { type Kysely, sql } from 'kysely';

// De beheerder ziet ook de bedragen en percentages voor bijzondere bijstand (R-050 in docs/context/wmo-melding/regels.md; R-065 en R-066 van inkomen; ADR-0048,
// tweede aanvulling 2026-12-26). Alleen een recht om te lezen: `teambeheer_<gemeente>` op `parameter`. Er staat niets van een inwoner in.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const recht = (opdracht: 'grant select on parameter to' | 'revoke select on parameter from') => `do $$
   begin
     execute format('${opdracht} %I', 'teambeheer_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  await sql.raw(recht('grant select on parameter to')).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  await sql.raw(recht('revoke select on parameter from')).execute(db);
}
