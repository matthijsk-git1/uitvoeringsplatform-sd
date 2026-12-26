import { type Kysely, sql } from 'kysely';

// De taak `mogelijke dubbele persoon` is af te handelen, met een reden uit een vaste lijst (R-006 in docs/context/wmo-melding/regels.md; ADR-0029,
// aanvulling 2026-12-25; AUD-076; akkoord van Matthijs op 2026-12-25).
//
// `taakafhandeling.reden` bestaat al (migratie 0035), voor een vrije reden bij een retourbericht. Bij een mogelijke dubbele persoon mag er geen vrije
// tekst in: die zou over de andere persoon gaan. De soort staat in `taak`, dus een check ziet haar niet; een trigger wel.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const OP = [
  `create or replace function taakafhandeling_dubbele() returns trigger
   language plpgsql
   set search_path = pg_catalog, public
   as $$
   begin
     if (select t.soort from public.taak t where t.id = new.taak) = 'mogelijke dubbele persoon'
        and (new.reden is null or new.reden not in ('identiteit vastgesteld', 'gegevens verschillen')) then
       raise exception 'taakafhandeling_dubbele: een reden uit de vaste lijst is verplicht (R-006)';
     end if;
     return new;
   end
   $$`,
  `create or replace trigger taakafhandeling_dubbele before insert on taakafhandeling
     for each row execute function taakafhandeling_dubbele()`,
] as const;

// Terug: de redenen blijven staan, want die passen ook in de kolom van migratie 0035.
const TERUG = [
  `drop trigger if exists taakafhandeling_dubbele on taakafhandeling`,
  `drop function if exists taakafhandeling_dubbele()`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of OP) await sql.raw(opdracht).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of TERUG) await sql.raw(opdracht).execute(db);
}
