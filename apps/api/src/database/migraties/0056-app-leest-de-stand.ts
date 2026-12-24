import { type Kysely, sql } from 'kysely';

// De app leest welke migratie het laatst is uitgevoerd (AUD-048; ADR-0014, aanvulling 2026-12-23). Zo ziet de API dat het schema
// van een gemeente achterloopt op de code, en bedient ze die gemeente niet half. Alleen de naam, en alleen lezen; er staan geen
// persoonsgegevens in. Vóór deze migratie mag de app dat niet, en ook daaraan ziet de API dat het schema achterloopt.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const RECHT = (opdracht: 'grant' | 'revoke', voorzetsel: 'to' | 'from') => `
  do $$
  declare
    app text := 'app_' || substring(current_database() from '^gemeente_(.+)$');
  begin
    execute format('${opdracht} select (name) on kysely_migration ${voorzetsel} %I', app);
  end
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  await sql.raw(RECHT('grant', 'to')).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  await sql.raw(RECHT('revoke', 'from')).execute(db);
}
