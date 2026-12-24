import { type Kysely, sql } from 'kysely';

// Een aanbieding geldt voor één versie van het verslag (R-028 in docs/context/wmo-aanvraag/regels.md; ADR-0037, aanvulling 2026-12-23).
//
// `aanbieding.verslagversie`: de laatst verstrekte versie van het verslag bij het aanbieden, 0 als er geen verstrekt verslag was.
// Null zijn alleen de aanbiedingen van vóór deze migratie. Welke versie de consulent toen zag, is niet meer vast te stellen: een
// tijdstip bewijst dat niet (LES-0023). Er wordt dus niets ingevuld. Een open aanbieding zonder versie telt als vervallen; wat al is
// bekendgemaakt, verandert niet. De app-rol heeft select en insert op de hele tabel (migratie 0029) en dus ook op deze kolom.
//
// Geen foreign key: een aanbieding hangt aan de aanvraag, het verslag aan de melding, en 0 is geen versie. Vernietigen (ADR-0041) gaat
// per zaak over beide tabellen.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const OPDRACHTEN = [
  `alter table aanbieding add column if not exists verslagversie integer`,
  `alter table aanbieding drop constraint if exists aanbieding_verslagversie_geldig`,
  `alter table aanbieding add constraint aanbieding_verslagversie_geldig check (verslagversie >= 0)`,
] as const;

// Terug gaat de versie verloren. Na opnieuw migreren vervallen de open aanbiedingen dan nog één keer.
const TERUG = [`alter table aanbieding drop column if exists verslagversie`] as const;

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
