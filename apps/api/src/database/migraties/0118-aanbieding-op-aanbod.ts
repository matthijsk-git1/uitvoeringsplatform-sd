import { type Kysely, sql } from 'kysely';

// Een aanbieding geldt voor de aanbieder en het product van dat moment (R-028, R-030 en R-031 in docs/context/wmo-aanvraag/regels.md, R-043 en
// R-044 van jeugd; ADR-0052, aanvulling 2026-12-28; akkoord van Matthijs op 2026-12-28). Anders gaat de hulp naar een aanbieder die de besluitvormer
// nooit zag.
//
// - `aanbieding`: de `aanbieder`, `categorie` en `code` van toen. Bij de Wmo hoort het product bij de voorziening.
// - `jeugdaanbieding`: alleen `categorie` en `code`. De aanbieder kiest de consulent in het concept, en die staat daar al.
//
// Wat er bij een oudere aanbieding gold, is niet bekend. Er wordt niets ingevuld, en zo'n aanbieding houdt het gedrag van toen: ze volgt het aanbod
// van nu. De app-rol heeft select en insert op beide tabellen, en dus ook op deze kolommen.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const OPDRACHTEN = [
  `alter table aanbieding add column if not exists aanbieder text references aanbieder (id)`,
  `alter table aanbieding add column if not exists categorie text`,
  `alter table aanbieding add column if not exists code text`,
  `alter table aanbieding drop constraint if exists aanbieding_aanbod_geldig`,
  `alter table aanbieding add constraint aanbieding_aanbod_geldig check (num_nulls(aanbieder, categorie, code) in (0, 3))`,
  `alter table jeugdaanbieding add column if not exists categorie text`,
  `alter table jeugdaanbieding add column if not exists code text`,
  `alter table jeugdaanbieding drop constraint if exists jeugdaanbieding_product_geldig`,
  `alter table jeugdaanbieding add constraint jeugdaanbieding_product_geldig check (num_nulls(categorie, code) in (0, 2))`,
] as const;

// Terug gaat verloren wat er bij het aanbieden gold; de aanbiedingen zelf blijven, met het gedrag van vóór deze migratie.
const TERUG = [
  `alter table aanbieding drop column if exists aanbieder, drop column if exists categorie, drop column if exists code`,
  `alter table jeugdaanbieding drop column if exists categorie, drop column if exists code`,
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
