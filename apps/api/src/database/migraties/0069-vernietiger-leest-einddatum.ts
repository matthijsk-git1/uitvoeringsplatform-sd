import { type Kysely, sql } from 'kysely';

// De rol vernietiger_<gemeente> leest de einddatum van een toekenning, zodat het commando een zaak waarvan de toekenning nog loopt zelf
// weigert, ook met een akkoord (R-036 in docs/context/archief/regels.md; ADR-0041, aanvulling 2026-12-24; AUD-085). Eén kolom erbij en
// verder niets: geen aanbieder, geen product en geen omvang. De app-rol leest de tabel al.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const recht = (opdracht: 'grant' | 'revoke'): string => `do $$
  begin
    execute format('${opdracht} select (einddatum) on toewijzing_aanbieder ${opdracht === 'grant' ? 'to' : 'from'} %I',
      'vernietiger_' || substring(current_database() from '^gemeente_(.+)$'));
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
