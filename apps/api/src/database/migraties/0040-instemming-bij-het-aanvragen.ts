import { type Kysely, sql } from 'kysely';

// Alsnog instemmen met berichten via het portaal bij het aanvragen (R-025; besluit 9 van briefing E; ADR-0037,
// aanvulling 2026-12-20). De instemming uit migratie 0011 kon alleen bij het melden worden gegeven. Wie toen niet
// instemde, kon wel aanvragen, maar het besluit kon daarna niet worden bekendgemaakt (R-030; B-007 art. 2:8).
//
// - `instemming_portaal.herkomst` kent nu ook `aanvragen in het portaal`.
// - Geen nieuwe rechten: de app-rol leest de tabel al en voegt toe (migratie 0011). Er wordt alleen toegevoegd.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const SCHEMA = [
  `alter table instemming_portaal drop constraint if exists instemming_portaal_herkomst_geldig`,
  `alter table instemming_portaal add constraint instemming_portaal_herkomst_geldig
    check (herkomst in ('melden in het portaal', 'aanvragen in het portaal'))`,
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of SCHEMA) await sql.raw(opdracht).execute(db);
}

// Terug naar de check van migratie 0011. Een instemming die bij het aanvragen is gegeven, blijft staan (er wordt
// alleen toegevoegd); de check geldt daarom alleen voor nieuwe rijen (`not valid`). Mag twee keer.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await sql`alter table instemming_portaal drop constraint if exists instemming_portaal_herkomst_geldig`.execute(db);
  await sql`alter table instemming_portaal add constraint instemming_portaal_herkomst_geldig
    check (herkomst in ('melden in het portaal')) not valid`.execute(db);
}
