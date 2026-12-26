import { type Kysely, sql } from 'kysely';

// Een gemeente kiest per domein welk team nieuwe zaken krijgt, en een zaak kan naar een ander team van hetzelfde domein (R-010 en R-023 in
// docs/context/wmo-melding/regels.md; R-041 in docs/context/jeugd/regels.md; ADR-0027 en ADR-0035, aanvulling 2026-12-25; AUD-017;
// akkoord van Matthijs op 2026-12-24).
//
// - `gemeente_instelling.wmo_team`: het team van de Wmo dat nieuwe meldingen krijgt. Nooit leeg: een melding moet altijd ergens
//   binnenkomen. Elke gemeente begint bij het standaardteam van migratie 0004, zoals het was. Voor Jeugd is er al `jeugdteam`
//   (migratie 0045); daar betekent leeg dat Jeugd bij deze gemeente uit staat.
// - Het beheer (teambeheer_<gemeente>) leest en wijzigt precies deze twee kolommen. De trigger van migratie 0065 legt elke wijziging
//   vast, met de beheerder als actor en het doel `inrichting beheren`; daarvoor krijgt de rol `execute` op de functie erachter, die
//   alleen binnen een trigger werkt.
// - Een melding en `wmo_team` wijzen alleen naar een team van de Wmo, zoals migratie 0046 voor Jeugd al regelt.
// - De app-rol mag het team van een melding en van een aanvraag jeugdhulp wijzigen. Verder verandert er niets aan wat ze mag.
// - `toewijzing` en `jeugdtoewijzing` zijn de geschiedenis van wie de zaak had. Een overdracht aan een ander team is daarin een rij zonder
//   consulent, met beide teams en een reden uit een eigen lijst. Bij Jeugd geldt het hoogste nummer: na zo'n rij heeft de aanvraag niemand.
//   De eerste toewijzing in het nieuwe team heeft geen reden nodig, want er is niemand van wie de zaak weggaat; elke andere vanaf nummer
//   twee wel. Dat hangt af van de vorige rij, en daarom toetst een trigger het.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const REDENEN = `('hoort bij een ander team', 'te hoge belasting', 'anders')`;
const HERVERDEELREDENEN = `('afwezig', 'uit dienst', 'te hoge belasting', 'anders')`;
const TEAMS_GELDIG = `van_team is not null and naar_team is not null and van_team <> naar_team`;
const GEEN_TEAMS = `van_team is null and naar_team is null`;

const RECHTEN = `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
     app text := 'app_' || gemeente;
     teambeheer text := 'teambeheer_' || gemeente;
   begin
     if not exists (select from pg_roles where rolname = teambeheer) then
       raise exception 'rol % ontbreekt: het init-script van postgres maakt hem bij een leeg volume (pnpm infra:down)',
         teambeheer;
     end if;
     execute format('grant update (team) on melding to %I', app);
     execute format('grant update (team) on jeugdaanvraag to %I', app);
     execute format('grant select (wmo_team, jeugdteam), update (wmo_team, jeugdteam) on gemeente_instelling to %I', teambeheer);
     execute format('grant execute on function
       inrichting_schrijven(text, text, text, text, text, text, jsonb, jsonb) to %I', teambeheer);
   end
   $$`;

const OP = [
  `create or replace function alleen_een_wmoteam() returns trigger
   language plpgsql
   set search_path = pg_catalog, public
   as $$
   declare
     _team text := to_jsonb(new)->>tg_argv[0];
   begin
     if exists (select 1 from team t where t.id = _team and t.domein <> 'wmo') then
       raise exception '%.% wijst alleen naar een team van de Wmo (ADR-0042)', tg_table_name, tg_argv[0];
     end if;
     return new;
   end
   $$`,
  `alter table gemeente_instelling add column if not exists wmo_team text not null default 'standaard' references team (id)`,
  `create or replace trigger gemeente_instelling_wmoteam before insert or update of wmo_team on gemeente_instelling
     for each row execute function alleen_een_wmoteam('wmo_team')`,
  `create or replace trigger melding_wmoteam before insert or update of team on melding
     for each row execute function alleen_een_wmoteam('team')`,

  `alter table toewijzing add column if not exists van_team text references team (id)`,
  `alter table toewijzing add column if not exists naar_team text references team (id)`,
  `alter table toewijzing drop constraint if exists toewijzing_soort_geldig`,
  `alter table toewijzing add constraint toewijzing_soort_geldig
     check (soort in ('verdeelregel', 'herverdelen', 'overdragen', 'ander team'))`,
  `alter table toewijzing drop constraint if exists toewijzing_hand_compleet`,
  `alter table toewijzing add constraint toewijzing_hand_compleet
     check (soort in ('verdeelregel', 'ander team') or (consulent is not null and reden is not null))`,
  `alter table toewijzing drop constraint if exists toewijzing_ander_team_compleet`,
  `alter table toewijzing add constraint toewijzing_ander_team_compleet check (
     case when soort = 'ander team'
       then consulent is null and reden is not null and reden in ${REDENEN} and ${TEAMS_GELDIG}
         and verdeelregel is null and geen_consulent_reden is null and (reden <> 'anders' or toelichting is not null)
       else ${GEEN_TEAMS} end)`,

  `alter table jeugdtoewijzing add column if not exists van_team text references team (id)`,
  `alter table jeugdtoewijzing add column if not exists naar_team text references team (id)`,
  `alter table jeugdtoewijzing alter column consulent drop not null`,
  `alter table jeugdtoewijzing drop constraint if exists jeugdtoewijzing_reden_geldig`,
  `alter table jeugdtoewijzing add constraint jeugdtoewijzing_reden_geldig check (
     case when naar_team is not null then reden is not null and reden in ${REDENEN}
     when nummer = 1 then reden is null and toelichting is null
     else (reden is null and toelichting is null) or (reden is not null and reden in ${HERVERDEELREDENEN}) end)`,
  `alter table jeugdtoewijzing drop constraint if exists jeugdtoewijzing_team_geldig`,
  `alter table jeugdtoewijzing add constraint jeugdtoewijzing_team_geldig check (
     case when consulent is null then ${TEAMS_GELDIG} else ${GEEN_TEAMS} end)`,
  `create or replace function jeugdtoewijzing_reden() returns trigger
   language plpgsql
   set search_path = pg_catalog, public
   as $$
   begin
     if new.reden is null and (select t.consulent from public.jeugdtoewijzing t
         where t.aanvraag = new.aanvraag and t.nummer < new.nummer order by t.nummer desc limit 1) is not null then
       raise exception 'jeugdtoewijzing_reden_geldig: herverdelen vraagt een reden (R-041)';
     end if;
     return new;
   end
   $$`,
  `create or replace trigger jeugdtoewijzing_reden before insert on jeugdtoewijzing
     for each row execute function jeugdtoewijzing_reden()`,
  RECHTEN,
] as const;

// Terug kan alleen zolang er geen zaak naar een ander team ging en de Wmo nog bij het standaardteam binnenkomt: de geschiedenis zou anders
// verdwijnen, en de keuze van de gemeente ook.
const TERUG = [
  `do $$
   begin
     if exists (select 1 from information_schema.columns
         where table_schema = 'public' and table_name = 'gemeente_instelling' and column_name = 'wmo_team') then
       if exists (select 1 from toewijzing where naar_team is not null)
           or exists (select 1 from jeugdtoewijzing where naar_team is not null) then
         raise exception 'er zijn zaken naar een ander team gegaan; die geschiedenis gaat niet weg (ADR-0027)';
       end if;
       if exists (select 1 from gemeente_instelling where wmo_team <> 'standaard') then
         raise exception 'de gemeente koos een ander team voor nieuwe meldingen; die keuze gaat niet weg (ADR-0035)';
       end if;
     end if;
   end
   $$`,
  `drop trigger if exists jeugdtoewijzing_reden on jeugdtoewijzing`,
  `drop function if exists jeugdtoewijzing_reden()`,
  `alter table jeugdtoewijzing drop constraint if exists jeugdtoewijzing_team_geldig`,
  `alter table jeugdtoewijzing drop constraint if exists jeugdtoewijzing_reden_geldig`,
  `alter table jeugdtoewijzing add constraint jeugdtoewijzing_reden_geldig check (
     case when nummer = 1 then reden is null and toelichting is null
     else reden is not null and reden in ${HERVERDEELREDENEN} end)`,
  `alter table jeugdtoewijzing alter column consulent set not null`,
  `alter table jeugdtoewijzing drop column if exists van_team, drop column if exists naar_team`,

  `alter table toewijzing drop constraint if exists toewijzing_ander_team_compleet`,
  `alter table toewijzing drop constraint if exists toewijzing_hand_compleet`,
  `alter table toewijzing add constraint toewijzing_hand_compleet
     check (soort = 'verdeelregel' or (consulent is not null and reden is not null))`,
  `alter table toewijzing drop constraint if exists toewijzing_soort_geldig`,
  `alter table toewijzing add constraint toewijzing_soort_geldig
     check (soort in ('verdeelregel', 'herverdelen', 'overdragen'))`,
  `alter table toewijzing drop column if exists van_team, drop column if exists naar_team`,

  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('revoke update (team) on melding from %I', 'app_' || gemeente);
     execute format('revoke update (team) on jeugdaanvraag from %I', 'app_' || gemeente);
     execute format('revoke select (jeugdteam), update (jeugdteam) on gemeente_instelling from %I', 'teambeheer_' || gemeente);
     execute format('revoke execute on function
       inrichting_schrijven(text, text, text, text, text, text, jsonb, jsonb) from %I', 'teambeheer_' || gemeente);
   end
   $$`,
  `drop trigger if exists melding_wmoteam on melding`,
  `drop trigger if exists gemeente_instelling_wmoteam on gemeente_instelling`,
  `alter table gemeente_instelling drop column if exists wmo_team`,
  `drop function if exists alleen_een_wmoteam()`,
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
