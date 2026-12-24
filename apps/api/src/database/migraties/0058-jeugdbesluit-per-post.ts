import { type Kysely, sql } from 'kysely';

// Een besluit van Jeugd per post (R-043 in docs/context/jeugd/regels.md; ADR-0031, aanvulling 2026-12-23).
//
// - `jeugdbesluit.kanaal`: 'portaal' of 'post', volgens de instemming van de ouder bij het vaststellen. Wat er al staat, ging via
//   het portaal: per post kon nog niet.
// - `jeugdbesluit.bekendgemaakt_op`: alleen nog via het portaal, waar vaststellen en bekendmaken samenvallen.
// - `jeugdbesluit_verzending`: de dag waarop de brief op de post ging. Pas die rij maakt een besluit per post bekend; hoogstens
//   één per besluit. De app-rol leest en voegt toe; geen andere rol heeft hier rechten.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const OPDRACHTEN = [
  `alter table jeugdbesluit add column if not exists kanaal text not null default 'portaal'`,
  `alter table jeugdbesluit alter column bekendgemaakt_op drop not null`,
  `alter table jeugdbesluit drop constraint if exists jeugdbesluit_dagtekening_klopt`,
  `alter table jeugdbesluit drop constraint if exists jeugdbesluit_kanaal_klopt`,
  `alter table jeugdbesluit add constraint jeugdbesluit_kanaal_klopt check (
    (kanaal = 'portaal' and bekendgemaakt_op is not null
      and dagtekening = (bekendgemaakt_op at time zone 'Europe/Amsterdam')::date)
    or (kanaal = 'post' and bekendgemaakt_op is null))`,
  `create table if not exists jeugdbesluit_verzending (
    aanvraag text primary key references jeugdbesluit (aanvraag),
    verzonden_op date not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint jeugdbesluit_verzending_niet_in_de_toekomst
      check (verzonden_op <= (tijdstip at time zone 'Europe/Amsterdam')::date)
  )`,
  `do $$
   begin
     execute format('grant select, insert on jeugdbesluit_verzending to %I',
       'app_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
] as const;

// Terug kan alleen zolang er geen besluit per post is; dat zou anders stil verdwijnen.
const TERUG = [
  `do $$
   begin
     if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'jeugdbesluit'
       and column_name = 'kanaal') then
       if exists (select 1 from jeugdbesluit where kanaal = 'post') then
         raise exception 'er is een besluit per post; de tabel gaat niet weg';
       end if;
     end if;
   end
   $$`,
  `drop table if exists jeugdbesluit_verzending`,
  `alter table jeugdbesluit drop constraint if exists jeugdbesluit_kanaal_klopt`,
  `alter table jeugdbesluit drop column if exists kanaal`,
  `alter table jeugdbesluit alter column bekendgemaakt_op set not null`,
  `alter table jeugdbesluit drop constraint if exists jeugdbesluit_dagtekening_klopt`,
  `alter table jeugdbesluit add constraint jeugdbesluit_dagtekening_klopt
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
