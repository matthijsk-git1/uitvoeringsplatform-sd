import { type Kysely, sql } from 'kysely';

// Het signaal voor de teamleider over e-mail die na 48 uur nog niet weg is (R-021 in docs/context/wmo-melding/regels.md; ADR-0031,
// aanvulling 2026-12-25; AUD-045). De app-rol ziet per bericht van de Wmo alleen de uitkomst van een poging, zoals bij Jeugd sinds
// migratie 0053. Geen tijdstip, reden of voorkeur: die zeggen iets over de inwoner en zijn hier niet nodig.
//
// Alleen een recht, geen tabel of gegevens. Herhaalbaar en zonder eigen transactie (LES-0014).

const recht = (opdracht: 'grant' | 'revoke') => `do $$
   declare
     app text := 'app_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('${opdracht} select (bericht, uitkomst) on kennisgevingverzending ${opdracht === 'grant' ? 'to' : 'from'} %I', app);
   end
   $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  await sql.raw(recht('grant')).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  await sql.raw(recht('revoke')).execute(db);
}
