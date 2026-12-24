import { type Kysely, sql } from 'kysely';

// Behandelen bij Jeugd (R-041 in docs/context/jeugd/regels.md; ADR-0042, optie 1A en 2A).
//
// - Een lid van een Jeugdteam heeft in dat team alleen een rol van Jeugd, en een lid van een Wmo-team alleen een rol van de
//   Wmo. Een trigger op `teamlid` toetst dat bij het toevoegen; een lidmaatschap wijzigt nooit (migratie 0026) en het domein
//   van een team ook niet (migratie 0044), dus daarmee blijft het kloppen.
// - Een aanvraag jeugdhulp en `gemeente_instelling.jeugdteam` wijzen alleen naar een Jeugdteam.
// - `jeugdtoewijzing`: wie de aanvraag kreeg, van wie en waarom. Nummer 1 is de eerste; het hoogste nummer geldt nu. Vanaf
//   de tweede is een reden verplicht, uit dezelfde lijst als bij de Wmo (R-010).
// - `jeugdoppakking`: de consulent pakte precies die toewijzing op. Na het herverdelen is er dus vanzelf nog niet opgepakt:
//   de stand wordt afgeleid en staat nergens (ADR-0029).
// - De app-rol leest en voegt toe. teambeheer_<gemeente> leest alleen wat nodig is om open werk te tellen (R-023, BH8).
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const OPDRACHTEN = [
  `alter table teamlid drop constraint if exists teamlid_rol_geldig`,
  `alter table teamlid add constraint teamlid_rol_geldig
     check (rol in ('consulent', 'teamleider', 'jeugdconsulent', 'jeugdteamleider'))`,
  `create or replace function teamlid_rol_past() returns trigger
   language plpgsql
   set search_path = pg_catalog, public
   as $$
   declare
     _domein text := (select t.domein from team t where t.id = new.team);
   begin
     if _domein is not null and _domein <> (case when new.rol like 'jeugd%' then 'jeugd' else 'wmo' end) then
       raise exception 'de rol % past niet bij een team van het domein % (ADR-0042)', new.rol, _domein;
     end if;
     return new;
   end
   $$`,
  `drop trigger if exists teamlid_rol_past on teamlid`,
  `create trigger teamlid_rol_past before insert on teamlid for each row execute function teamlid_rol_past()`,

  `create or replace function alleen_een_jeugdteam() returns trigger
   language plpgsql
   set search_path = pg_catalog, public
   as $$
   declare
     _team text := to_jsonb(new)->>tg_argv[0];
   begin
     if exists (select 1 from team t where t.id = _team and t.domein <> 'jeugd') then
       raise exception '%.% wijst alleen naar een Jeugdteam (ADR-0042)', tg_table_name, tg_argv[0];
     end if;
     return new;
   end
   $$`,
  `drop trigger if exists jeugdaanvraag_jeugdteam on jeugdaanvraag`,
  `create trigger jeugdaanvraag_jeugdteam before insert or update of team on jeugdaanvraag
     for each row execute function alleen_een_jeugdteam('team')`,
  `drop trigger if exists gemeente_instelling_jeugdteam on gemeente_instelling`,
  `create trigger gemeente_instelling_jeugdteam before insert or update of jeugdteam on gemeente_instelling
     for each row execute function alleen_een_jeugdteam('jeugdteam')`,

  `create table if not exists jeugdtoewijzing (
    aanvraag text not null references jeugdaanvraag (id),
    nummer integer not null,
    consulent text not null,
    reden text,
    toelichting text,
    actor text not null,
    tijdstip timestamptz not null,
    primary key (aanvraag, nummer),
    constraint jeugdtoewijzing_nummer_geldig check (nummer >= 1),
    constraint jeugdtoewijzing_reden_geldig check (
      case when nummer = 1 then reden is null and toelichting is null
      else reden is not null and reden in ('afwezig', 'uit dienst', 'te hoge belasting', 'anders') end),
    constraint jeugdtoewijzing_toelichting_geldig check (
      (toelichting is null or length(toelichting) between 1 and 500) and (reden is distinct from 'anders' or toelichting is not null))
  )`,
  `create index if not exists jeugdtoewijzing_consulent on jeugdtoewijzing (consulent)`,
  `create table if not exists jeugdoppakking (
    aanvraag text not null,
    nummer integer not null,
    tijdstip timestamptz not null,
    primary key (aanvraag, nummer),
    foreign key (aanvraag, nummer) references jeugdtoewijzing (aanvraag, nummer)
  )`,
  `create index if not exists jeugdaanvraag_team on jeugdaanvraag (team)`,
  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
     app text := 'app_' || gemeente;
     teambeheer text := 'teambeheer_' || gemeente;
   begin
     if not exists (select from pg_roles where rolname = teambeheer) then
       raise exception 'rol % ontbreekt: het init-script van postgres maakt hem bij een leeg volume (pnpm infra:down)',
         teambeheer;
     end if;
     execute format('grant select, insert on jeugdtoewijzing, jeugdoppakking to %I', app);
     execute format('grant select (id, team) on jeugdaanvraag to %I', teambeheer);
     execute format('grant select (aanvraag, nummer, consulent) on jeugdtoewijzing to %I', teambeheer);
   end
   $$`,
] as const;

// Terug kan alleen zolang er geen toewijzing en geen lid met een rol van Jeugd is; die zouden anders stil verdwijnen of
// niet meer passen.
const TERUG = [
  `do $$
   begin
     if exists (select 1 from teamlid where rol like 'jeugd%') then
       raise exception 'er zijn leden met een rol van Jeugd; de rollen gaan niet weg (ADR-0042)';
     end if;
     if to_regclass('public.jeugdtoewijzing') is not null then
       if exists (select 1 from jeugdtoewijzing) then
         raise exception 'er zijn toegewezen aanvragen jeugdhulp; de tabellen gaan niet weg (ADR-0042)';
       end if;
     end if;
   end
   $$`,
  `drop table if exists jeugdoppakking`,
  `drop table if exists jeugdtoewijzing`,
  `drop index if exists jeugdaanvraag_team`,
  `do $$
   declare
     teambeheer text := 'teambeheer_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     if exists (select from pg_roles where rolname = teambeheer) then
       execute format('revoke all (id, team) on jeugdaanvraag from %I', teambeheer);
     end if;
   end
   $$`,
  `drop trigger if exists gemeente_instelling_jeugdteam on gemeente_instelling`,
  `drop trigger if exists jeugdaanvraag_jeugdteam on jeugdaanvraag`,
  `drop function if exists alleen_een_jeugdteam()`,
  `drop trigger if exists teamlid_rol_past on teamlid`,
  `drop function if exists teamlid_rol_past()`,
  `alter table teamlid drop constraint if exists teamlid_rol_geldig`,
  `alter table teamlid add constraint teamlid_rol_geldig check (rol in ('consulent', 'teamleider'))`,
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
