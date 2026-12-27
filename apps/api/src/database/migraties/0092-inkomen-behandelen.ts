import { type Kysely, sql } from 'kysely';

// Behandelen bij Inkomen (R-072 in docs/context/inkomen/regels.md; ADR-0050, optie 1B). Zoals 0046 voor Jeugd.
//
// - `inkomenstoewijzing`: wie de aanvraag kreeg, van wie en waarom. Nummer 1 is de eerste; het hoogste nummer geldt nu. Vanaf de tweede is een
//   reden verplicht, uit dezelfde lijst als bij de andere domeinen (R-010 van wmo-melding).
// - `inkomensoppakking`: de consulent pakte precies die toewijzing op. Na het herverdelen is er dus vanzelf nog niet opgepakt: de stand wordt
//   afgeleid en staat nergens (ADR-0029).
// - Alleen `inkomen_<gemeente>` leest en voegt toe. Van wat gedeeld is, leest die rol nu ook de leden en de namen van teams, en of een kennisgeving
//   klaar is.
// - `inkomen_open_werk`: bij welke consulent van welk team nog werk ligt, zonder aantal en zonder aanvraag. teambeheer_<gemeente> leest alleen deze
//   view en geen tabel van Inkomen (R-023, BH8; ADR-0050: het antwoord is ja of nee).
//
// Up weigert als een rol ontbreekt, zoals 0086. Herhaalbaar en zonder eigen transactie (LES-0014).

const STAPPEN_UP = [
  `create table if not exists inkomenstoewijzing (
    aanvraag text not null references inkomensaanvraag (id),
    nummer integer not null,
    consulent text not null,
    reden text,
    toelichting text,
    actor text not null,
    tijdstip timestamptz not null,
    constraint inkomenstoewijzing_pkey primary key (aanvraag, nummer),
    constraint inkomenstoewijzing_nummer_geldig check (nummer >= 1),
    constraint inkomenstoewijzing_reden_geldig check (
      case when nummer = 1 then reden is null and toelichting is null
      else reden is not null and reden in ('afwezig', 'uit dienst', 'te hoge belasting', 'anders') end),
    constraint inkomenstoewijzing_toelichting_geldig check (
      (toelichting is null or length(toelichting) between 1 and 500) and (reden is distinct from 'anders' or toelichting is not null))
  )`,
  `create index if not exists inkomenstoewijzing_consulent on inkomenstoewijzing (consulent)`,
  `create index if not exists inkomensaanvraag_team on inkomensaanvraag (team)`,
  `create table if not exists inkomensoppakking (
    aanvraag text not null,
    nummer integer not null,
    tijdstip timestamptz not null,
    constraint inkomensoppakking_pkey primary key (aanvraag, nummer),
    constraint inkomensoppakking_toewijzing foreign key (aanvraag, nummer) references inkomenstoewijzing (aanvraag, nummer)
  )`,
  `create or replace view inkomen_open_werk with (security_barrier = true) as
    select distinct a.team, t.consulent
    from inkomensaanvraag a
    join inkomenstoewijzing t on t.aanvraag = a.id
    where not exists (select 1 from inkomenstoewijzing l where l.aanvraag = t.aanvraag and l.nummer > t.nummer)`,
  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
     inkomen text := 'inkomen_' || gemeente;
     teambeheer text := 'teambeheer_' || gemeente;
     rol text;
   begin
     foreach rol in array array[inkomen, teambeheer] loop
       if not exists (select from pg_roles where rolname = rol) then
         raise exception 'rol % ontbreekt: draai eerst het commando "rollen --voer-uit" van de API (ADR-0050)', rol;
       end if;
     end loop;
     execute format('grant select, insert on inkomenstoewijzing, inkomensoppakking to %I', inkomen);
     execute format('grant select (naam) on team to %I', inkomen);
     execute format('grant select (team, medewerker, rol) on teamlid to %I', inkomen);
     execute format('grant select (id, weergavenaam) on medewerker to %I', inkomen);
     execute format('grant select (bericht, uitkomst) on inkomenskennisgeving to %I', inkomen);
     execute format('grant select on inkomen_open_werk to %I', teambeheer);
   end
   $$`,
] as const;

// Terug kan alleen zolang er geen toewijzing is; die zou anders stil verdwijnen.
const STAPPEN_DOWN = [
  `do $$
   declare
     inkomen text := 'inkomen_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     if to_regclass('public.inkomenstoewijzing') is not null then
       if exists (select 1 from inkomenstoewijzing) then
         raise exception 'er zijn toegewezen aanvragen bijzondere bijstand; de tabellen gaan niet weg (ADR-0050)';
       end if;
     end if;
     execute format('revoke select (naam) on team from %I', inkomen);
     execute format('revoke select (team, medewerker, rol) on teamlid from %I', inkomen);
     execute format('revoke select (id, weergavenaam) on medewerker from %I', inkomen);
     execute format('revoke select (bericht, uitkomst) on inkomenskennisgeving from %I', inkomen);
   end
   $$`,
  `drop view if exists inkomen_open_werk`,
  `drop table if exists inkomensoppakking`,
  `drop table if exists inkomenstoewijzing`,
  `drop index if exists inkomensaanvraag_team`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of STAPPEN_UP) await sql.raw(opdracht).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of STAPPEN_DOWN) await sql.raw(opdracht).execute(db);
}
