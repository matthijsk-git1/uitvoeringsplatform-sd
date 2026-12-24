import { type Kysely, sql } from 'kysely';

// Een aanbieding geldt voor de toets en de ondertekening van de gemeente op dat moment (R-028 en R-030 in
// docs/context/wmo-aanvraag/regels.md, R-043 van jeugd; ADR-0037, aanvulling 2026-12-24; AUD-016). Anders gaat een besluit uit met een
// ondertekening die de toetser nooit zag, of zonder de toets die bij het aanbieden verplicht was.
//
// - `aanbieding`: `toets`, `functie` en `mandaatbesluit` van toen. Zonder `toets` is het een aanbieding van vóór deze migratie.
// - `jeugdaanbieding`: `functie` en `mandaatbesluit`. Jeugd kent geen toets, dus zegt `ondertekening_vastgelegd` of ze zijn bewaard: een
//   gemeente kan aanbieden terwijl beide nog niet zijn ingesteld.
//
// Wat er bij een oudere aanbieding gold, is niet bekend. Er wordt niets ingevuld, en zo'n aanbieding houdt het gedrag van toen: ze volgt de
// instelling van nu. De app-rol heeft select en insert op beide tabellen, en dus ook op deze kolommen.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const OPDRACHTEN = [
  `alter table aanbieding add column if not exists toets text`,
  `alter table aanbieding add column if not exists functie text`,
  `alter table aanbieding add column if not exists mandaatbesluit text`,
  `alter table aanbieding drop constraint if exists aanbieding_inrichting_geldig`,
  `alter table aanbieding add constraint aanbieding_inrichting_geldig check (
     case when toets is null then functie is null and mandaatbesluit is null else toets in ('altijd', 'nooit') end)`,
  `alter table jeugdaanbieding add column if not exists ondertekening_vastgelegd boolean not null default false`,
  `alter table jeugdaanbieding add column if not exists functie text`,
  `alter table jeugdaanbieding add column if not exists mandaatbesluit text`,
  `alter table jeugdaanbieding drop constraint if exists jeugdaanbieding_ondertekening_geldig`,
  `alter table jeugdaanbieding add constraint jeugdaanbieding_ondertekening_geldig check (
     ondertekening_vastgelegd or (functie is null and mandaatbesluit is null))`,
] as const;

// Terug gaat verloren wat er bij het aanbieden gold; de aanbiedingen zelf blijven, met het gedrag van vóór deze migratie.
const TERUG = [
  `alter table aanbieding drop column if exists toets, drop column if exists functie, drop column if exists mandaatbesluit`,
  `alter table jeugdaanbieding drop column if exists ondertekening_vastgelegd, drop column if exists functie,
     drop column if exists mandaatbesluit`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of OPDRACHTEN) await sql.raw(opdracht).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of TERUG) await sql.raw(opdracht).execute(db);
}
