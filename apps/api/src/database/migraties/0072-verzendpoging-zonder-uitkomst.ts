import { type Kysely, sql } from 'kysely';

// De verzender legt een poging vast vóór hij het bericht aanbiedt, en de uitkomst erna (R-033 in docs/context/wmo-aanvraag/regels.md, R-045 in
// docs/context/jeugd/regels.md; ADR-0044, aanvulling 2026-12-24; AUD-044). Valt de database daartussen weg, dan blijft de poging staan met
// de uitkomst `onbekend`.
//
// - Een poging begint met `onbekend`; `aangenomen` en `transportfout` mogen ook nog meteen, zoals tot nu toe.
// - De verzender mag van een poging alleen de uitkomst wijzigen. De trigger laat dat één keer toe, van `onbekend` naar `aangenomen` of
//   `transportfout`, voor elke rol: wat vaststaat, verandert niet meer.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).
const TABELLEN = ['verzendpoging', 'jeugdverzendpoging'] as const;

const VAST = `
  create or replace function verzendpoging_uitkomst_eenmalig() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    if old.uitkomst <> 'onbekend' or new.uitkomst = 'onbekend' then
      raise exception 'de uitkomst van een verzendpoging verandert alleen als ze onbekend is, één keer (AUD-044)';
    end if;
    return new;
  end
  $$`;

const recht = (opdracht: 'grant' | 'revoke') => `do $$
  declare
    verzender text := 'ketenverzender_' || substring(current_database() from '^gemeente_(.+)$');
  begin
    execute format('${opdracht} update (uitkomst) on ${TABELLEN.join(', ')} ${opdracht === 'grant' ? 'to' : 'from'} %I', verzender);
  end
  $$`;

const OPDRACHTEN = [
  VAST,
  ...TABELLEN.flatMap((tabel) => [
    `alter table ${tabel} drop constraint if exists ${tabel}_uitkomst_geldig`,
    `alter table ${tabel} add constraint ${tabel}_uitkomst_geldig
      check (uitkomst in ('aangenomen', 'transportfout', 'onbekend'))`,
    `drop trigger if exists ${tabel}_uitkomst_eenmalig on ${tabel}`,
    `create trigger ${tabel}_uitkomst_eenmalig before update of uitkomst on ${tabel}
      for each row execute function verzendpoging_uitkomst_eenmalig()`,
  ]),
  recht('grant'),
] as const;

// Een poging zonder uitkomst past niet in het oude schema, en zegt dat een bericht misschien is aangekomen: dan gaat de migratie niet terug.
const TERUG = [
  `do $$
   begin
     if exists (select 1 from verzendpoging where uitkomst = 'onbekend')
       or exists (select 1 from jeugdverzendpoging where uitkomst = 'onbekend') then
       raise exception 'er zijn verzendpogingen zonder uitkomst; de migratie gaat niet terug (AUD-044)';
     end if;
   end
   $$`,
  recht('revoke'),
  ...TABELLEN.flatMap((tabel) => [
    `drop trigger if exists ${tabel}_uitkomst_eenmalig on ${tabel}`,
    `alter table ${tabel} drop constraint if exists ${tabel}_uitkomst_geldig`,
    `alter table ${tabel} add constraint ${tabel}_uitkomst_geldig check (uitkomst in ('aangenomen', 'transportfout'))`,
  ]),
  `drop function if exists verzendpoging_uitkomst_eenmalig()`,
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
