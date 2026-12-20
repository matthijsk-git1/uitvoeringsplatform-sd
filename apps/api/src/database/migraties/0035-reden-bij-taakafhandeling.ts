import { type Kysely, sql } from 'kysely';

// De reden bij het afhandelen van een taak (R-033; ADR-0038, aanvulling 2026-12-20): de consulent kan een taak
// `retourbericht` afhandelen zonder opnieuw te versturen, met een verplichte reden. De reden staat bij de
// afhandeling, niet in de audit (de audit bevat geen vrije tekst).
//
// - `taakafhandeling.reden`: null bij elke andere afhandeling (een overdracht, opnieuw versturen, een correctie).
// - Een reden is niet leeg en hoogstens 500 tekens, zoals de reden bij "niet via het berichtenverkeer".
// - Geen nieuwe rechten: de app-rol voegt al toe aan `taakafhandeling` en leest haar (migratie 0013); bijwerken kan
//   ze niet, dus een reden verandert niet meer.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const SCHEMA = [
  `alter table taakafhandeling add column if not exists reden text`,
  `alter table taakafhandeling drop constraint if exists taakafhandeling_reden_geldig`,
  `alter table taakafhandeling add constraint taakafhandeling_reden_geldig
    check (reden is null or (length(btrim(reden)) > 0 and length(reden) <= 500))`,
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of SCHEMA) await sql.raw(opdracht).execute(db);
}

// Terug naar de stand van migratie 0034: de kolom weg, met de redenen. Mag twee keer.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await sql`alter table taakafhandeling drop constraint if exists taakafhandeling_reden_geldig`.execute(db);
  await sql`alter table taakafhandeling drop column if exists reden`.execute(db);
}
