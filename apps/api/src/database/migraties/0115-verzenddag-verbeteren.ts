import { type Kysely, sql } from 'kysely';
import { bewaakAfhandeling } from './0112-betaling-buiten-het-systeem.js';

// De dag van verzending van een besluit over bijzondere bijstand verbeteren (R-068 in docs/context/inkomen/regels.md; B-007 art. 3:41 en 6:8; ADR-0047, aanvulling
// 2026-12-28; V-I33).
//
// - `inkomensbekendmaking_verbetering`: een rij per verbetering, naast de eerste dag. Niemand wijzigt of verwijdert er een; alleen de vernietiger, met het dossier.
//   Alleen bij een besluit per post, nooit vóór de dagtekening, nooit in de toekomst, en altijd met een reden.
// - `geldende_inkomensbekendmaking`: de laatste verbetering, of anders de eerste dag. Wat rekent met de dag van bekendmaken, leest deze view: de vernietigingslijst, het
//   betalen en `betaalafhandeling_bewaak` (0112).
// - `inkomen_<gemeente>` leest en voegt toe. `vernietiger_<gemeente>` verwijdert, en leest alleen het nummer; uit de view ook de laatste dag voor bezwaar.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const metRollen = (opdrachten: readonly string[]) => `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     ${opdrachten.join('\n     ')}
   end
   $$`;

const STAPPEN_UP = [
  `create table if not exists inkomensbekendmaking_verbetering (
    aanvraag text not null,
    volgnummer integer not null,
    nummer integer not null,
    kanaal text not null generated always as ('post') stored,
    bekendgemaakt_op date not null,
    bezwaar_tot date not null,
    reden text not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint inkomensbekendmaking_verbetering_pkey primary key (aanvraag, volgnummer, nummer),
    constraint inkomensbekendmaking_verbetering_van_post foreign key (aanvraag, volgnummer, kanaal)
      references inkomensbekendmaking (aanvraag, volgnummer, kanaal),
    constraint inkomensbekendmaking_verbetering_niet_in_de_toekomst check (bekendgemaakt_op <= (tijdstip at time zone 'Europe/Amsterdam')::date),
    constraint inkomensbekendmaking_verbetering_zes_weken_bezwaar check (bezwaar_tot >= bekendgemaakt_op + 42),
    constraint inkomensbekendmaking_verbetering_reden_geldig check (btrim(reden) <> '' and char_length(reden) <= 500)
  )`,
  `create or replace view geldende_inkomensbekendmaking with (security_barrier) as
    select k.aanvraag, k.volgnummer, k.kanaal,
      coalesce(v.bekendgemaakt_op, k.bekendgemaakt_op) as bekendgemaakt_op, coalesce(v.bezwaar_tot, k.bezwaar_tot) as bezwaar_tot
    from inkomensbekendmaking k
    left join lateral (
      select w.bekendgemaakt_op, w.bezwaar_tot from inkomensbekendmaking_verbetering w
      where w.aanvraag = k.aanvraag and w.volgnummer = k.volgnummer order by w.nummer desc limit 1
    ) v on true`,
  // De volgorde is die van de lock op de aanvraag (`vergrendelAanvraag`); de sleutel vangt wat daarbuiten gebeurt.
  `create or replace function inkomensbekendmaking_verbetering_bewaak() returns trigger language plpgsql set search_path = public, pg_temp as $$
   begin
     if exists (select 1 from inkomensbesluit b
         where b.aanvraag = new.aanvraag and b.volgnummer = new.volgnummer and new.bekendgemaakt_op < b.dagtekening) then
       raise exception 'een besluit is niet bekendgemaakt voordat het is vastgesteld' using errcode = 'check_violation';
     end if;
     if new.nummer <> 1 + (select count(*) from inkomensbekendmaking_verbetering v where v.aanvraag = new.aanvraag and v.volgnummer = new.volgnummer) then
       raise exception 'verbeteringen volgen op elkaar' using errcode = 'check_violation';
     end if;
     if exists (select 1 from geldende_inkomensbekendmaking g
         where g.aanvraag = new.aanvraag and g.volgnummer = new.volgnummer and g.bekendgemaakt_op = new.bekendgemaakt_op) then
       raise exception 'deze dag van verzending staat er al' using errcode = 'check_violation';
     end if;
     return new;
   end
   $$`,
  `create or replace trigger inkomensbekendmaking_verbetering_bewaak before insert on inkomensbekendmaking_verbetering
     for each row execute function inkomensbekendmaking_verbetering_bewaak()`,
  bewaakAfhandeling('geldende_inkomensbekendmaking'),
  metRollen([
    `execute format('grant select, insert on inkomensbekendmaking_verbetering to %I', 'inkomen_' || gemeente);`,
    `execute format('grant select on geldende_inkomensbekendmaking to %I', 'inkomen_' || gemeente);`,
    `execute format('grant delete on inkomensbekendmaking_verbetering to %I', 'vernietiger_' || gemeente);`,
    `execute format('grant select (aanvraag) on inkomensbekendmaking_verbetering to %I', 'vernietiger_' || gemeente);`,
    `execute format('grant select (aanvraag, volgnummer, bezwaar_tot) on geldende_inkomensbekendmaking to %I', 'vernietiger_' || gemeente);`,
  ]),
] as const;

// Een verbetering is bewijs van wanneer de termijn begon: terug kan alleen zolang er geen is.
const STAPPEN_DOWN = [
  `do $$
   begin
     if to_regclass('public.inkomensbekendmaking_verbetering') is not null then
       if exists (select 1 from inkomensbekendmaking_verbetering) then
         raise exception 'er is een dag van verzending verbeterd; de tabel gaat niet weg (ADR-0047)';
       end if;
     end if;
   end
   $$`,
  bewaakAfhandeling('inkomensbekendmaking'),
  `drop view if exists geldende_inkomensbekendmaking`,
  `drop table if exists inkomensbekendmaking_verbetering`,
  `drop function if exists inkomensbekendmaking_verbetering_bewaak()`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
}
