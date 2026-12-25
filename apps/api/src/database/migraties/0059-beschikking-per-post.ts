import { type Kysely, sql } from 'kysely';

// Een beschikking van de Wmo per post (R-030 in docs/context/wmo-aanvraag/regels.md; ADR-0037, aanvulling 2026-12-23).
//
// - `beschikking.kanaal`: 'portaal' of 'post', volgens de instemming van de cliënt bij het vaststellen. Wat er al staat, ging via
//   het portaal: per post kon nog niet.
// - `beschikking.vastgesteld_op`: per post is er bij het vaststellen nog geen `bekendgemaakt_op`; de taak van de consulent noemt
//   sinds wanneer de brief ligt.
// - `beschikking.bekendgemaakt_op`: alleen nog via het portaal, waar vaststellen en bekendmaken samenvallen.
// - `beschikking_verzending`: de dag waarop de brief op de post ging. Pas die rij maakt een beschikking per post bekend;
//   hoogstens één per beschikking. De app-rol leest en voegt toe. De vernietiger verwijdert haar met de zaak, en leest de
//   dag van bekendmaken: daar begint de bewaartermijn (R-034).
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const OPDRACHTEN = [
  `alter table beschikking add column if not exists kanaal text not null default 'portaal'`,
  `alter table beschikking add column if not exists vastgesteld_op timestamptz`,
  `alter table beschikking alter column bekendgemaakt_op drop not null`,
  `alter table beschikking drop constraint if exists beschikking_dagtekening_is_dag_van_bekendmaken`,
  `alter table beschikking drop constraint if exists beschikking_kanaal_klopt`,
  `alter table beschikking add constraint beschikking_kanaal_klopt check (
    (kanaal = 'portaal' and bekendgemaakt_op is not null
      and dagtekening = (bekendgemaakt_op at time zone 'Europe/Amsterdam')::date)
    or (kanaal = 'post' and bekendgemaakt_op is null and vastgesteld_op is not null
      and dagtekening = (vastgesteld_op at time zone 'Europe/Amsterdam')::date))`,
  `create table if not exists beschikking_verzending (
    aanvraag text primary key references beschikking (aanvraag),
    verzonden_op date not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint beschikking_verzending_niet_in_de_toekomst
      check (verzonden_op <= (tijdstip at time zone 'Europe/Amsterdam')::date)
  )`,
  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select, insert on beschikking_verzending to %I', 'app_' || gemeente);
     execute format('grant delete on beschikking_verzending to %I', 'vernietiger_' || gemeente);
     execute format('grant select (aanvraag, verzonden_op) on beschikking_verzending to %I', 'vernietiger_' || gemeente);
     execute format('grant select (kanaal) on beschikking to %I', 'vernietiger_' || gemeente);
   end
   $$`,
] as const;

// Terug kan alleen zolang er geen beschikking per post is; die zou anders stil verdwijnen.
const TERUG = [
  `do $$
   begin
     if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'beschikking'
       and column_name = 'kanaal') then
       if exists (select 1 from beschikking where kanaal = 'post') then
         raise exception 'er is een beschikking per post; de tabel gaat niet weg';
       end if;
     end if;
   end
   $$`,
  `drop table if exists beschikking_verzending`,
  `alter table beschikking drop constraint if exists beschikking_kanaal_klopt`,
  `alter table beschikking drop column if exists kanaal`,
  `alter table beschikking drop column if exists vastgesteld_op`,
  `alter table beschikking alter column bekendgemaakt_op set not null`,
  `alter table beschikking drop constraint if exists beschikking_dagtekening_is_dag_van_bekendmaken`,
  `alter table beschikking add constraint beschikking_dagtekening_is_dag_van_bekendmaken
    check (dagtekening = (bekendgemaakt_op at time zone 'Europe/Amsterdam')::date)`,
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
