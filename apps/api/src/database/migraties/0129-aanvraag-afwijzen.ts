import { type Kysely, sql } from 'kysely';

// Een aanvraag voor de Wmo afwijzen (R-088 in docs/context/wmo-aanvraag/regels.md; ADR-0055, optie 1A).
//
// - `conceptbeschikking`: de uitkomst (`toekenning` of `afwijzing`) en wat de consulent bij een afwijzing vastlegt: de gronden, wat de gemeente
//   vroeg en op welke dagen, en of de afwijzing steunt op gegevens die afwijken. `opvang` is van het systeem: ging het toen om opvang of beschermd
//   wonen, dan geldt een ander artikel. Een concept mag onvolledig zijn, maar mengt de twee uitkomsten nooit.
// - `beschikking`: de uitkomst, gelijk aan die in de momentopname. Zo weet de vernietiger zonder de inhoud welk besluit een toekenning is (R-034).
//
// Wat er al staat, is een toekenning: iets anders kon niet. De app-rol heeft select en insert op beide tabellen, en dus ook op deze kolommen; de
// vernietiger leest van `beschikking` ook de uitkomst.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const OPDRACHTEN = [
  `alter table conceptbeschikking add column if not exists uitkomst text not null default 'toekenning'`,
  `alter table conceptbeschikking add column if not exists afwijzingsgronden text[]`,
  `alter table conceptbeschikking add column if not exists gevraagd text`,
  `alter table conceptbeschikking add column if not exists gevraagd_op date[]`,
  `alter table conceptbeschikking add column if not exists steunt_op_afwijkende_gegevens boolean`,
  `alter table conceptbeschikking add column if not exists opvang boolean`,
  `alter table conceptbeschikking drop constraint if exists conceptbeschikking_past_bij_uitkomst`,
  // Een check laat onbekend door: daarom `case` met alleen `is null`, `is not null` en vergelijkingen op wat al niet null is.
  `alter table conceptbeschikking add constraint conceptbeschikking_past_bij_uitkomst check (case uitkomst
    when 'toekenning' then
      num_nonnulls(afwijzingsgronden, gevraagd, gevraagd_op, steunt_op_afwijkende_gegevens, opvang) = 0
    when 'afwijzing' then
      num_nulls(afwijzingsgronden, gevraagd_op, opvang) = 0
      and afwijzingsgronden <@ array['eigen mogelijkheden', 'andere wet', 'andere gemeente', 'werkt niet mee']
      and not (opvang and 'andere gemeente' = any(afwijzingsgronden))
      and ('werkt niet mee' = any(afwijzingsgronden) or (gevraagd is null and cardinality(gevraagd_op) = 0))
      and num_nonnulls(ingangsdatum, einddatum, omvang_volume, omvang_eenheid, omvang_frequentie) = 0
      and not niet_via_berichtenverkeer
    else false end)`,
  `alter table beschikking add column if not exists uitkomst text not null default 'toekenning'`,
  `alter table beschikking drop constraint if exists beschikking_uitkomst_als_in_de_tekst`,
  `alter table beschikking add constraint beschikking_uitkomst_als_in_de_tekst check (
    uitkomst in ('toekenning', 'afwijzing') and (uitkomst = 'afwijzing') = (coalesce(inhoud ->> 'uitkomst', '') = 'afwijzing'))`,
  `do $$
   begin
     execute format('grant select (uitkomst) on beschikking to %I', 'vernietiger_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
] as const;

// Terug kan alleen zolang er geen afwijzing is: zonder de kolommen zou ze een leeg concept of een toekenning lijken.
const TERUG = [
  `do $$
   begin
     if exists (select from information_schema.columns
                where table_schema = current_schema() and table_name = 'conceptbeschikking' and column_name = 'uitkomst') then
       if exists (select 1 from conceptbeschikking where uitkomst = 'afwijzing') then
         raise exception 'er is een afwijzing; de kolommen gaan niet weg';
       end if;
     end if;
   end
   $$`,
  `alter table beschikking drop constraint if exists beschikking_uitkomst_als_in_de_tekst`,
  `alter table beschikking drop column if exists uitkomst`,
  `alter table conceptbeschikking drop constraint if exists conceptbeschikking_past_bij_uitkomst`,
  `alter table conceptbeschikking drop column if exists uitkomst, drop column if exists afwijzingsgronden,
    drop column if exists gevraagd, drop column if exists gevraagd_op,
    drop column if exists steunt_op_afwijkende_gegevens, drop column if exists opvang`,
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
