import { type Kysely, sql } from 'kysely';
import * as m0105 from './0105-betaalstop.js';

// De hele database was weg, en kwam terug uit een back-up (R-069 in docs/context/inkomen/regels.md; ADR-0049, "Na een herstel"; V-I21). Dan staat hier niets over
// de betalingen van na de back-up. Het betaalproces leest ze uit het financiële systeem, en een mens zegt bij elk van welke aanvraag ze is.
//
// - `betaallijst`: het betaalproces las de lijst bij deze stop. Zonder die rij kan het betalen niet aan.
// - `gevonden_betaling`: een opdracht in die lijst die deze database niet kende, met alle standen tot dan toe.
// - `gevonden_betaling_uitkomst`: de aanvraag waar ze bij hoort, of null als die er niet meer is. Hoort ze bij een aanvraag, dan komt ze in dezelfde transactie in
//   het betaaljournaal, met haar eigen kenmerk en wat het financiële systeem zei. Daarna geldt alles wat voor een aangeboden opdracht geldt: er komt geen tweede.
// - Was er na het herstel al opnieuw besloten, dan staat er een nieuwe opdracht klaar die nooit is aangeboden. De gevonden betaling komt daarvoor in de plaats.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const NIET_GELEZEN = `exists (select 1 from betaalstop s where s.id = new.stop and not s.journaal_bekend
         and not exists (select 1 from betaallijst l where l.stop = s.id))`;
/** Ze staat niet in het betaaljournaal van een aanvraag. */
const NIET_GEKOPPELD = `not exists (select 1 from gevonden_betaling_uitkomst u where u.kenmerk = g.kenmerk and u.aanvraag is not null)`;

const STAPPEN_UP = [
  `create table if not exists betaallijst (
    stop text primary key references betaalstop (id),
    tijdstip timestamptz not null
  )`,
  // De standen kunnen alleen op elkaar volgen zoals in migratie 0102. Klopt er een niet, dan wordt de hele lijst niet gelezen, en blijft het betalen dicht.
  `create table if not exists gevonden_betaling (
    kenmerk text primary key,
    stop text not null references betaalstop (id),
    naam text not null,
    rekeningnummer text not null,
    bedrag integer not null,
    ontvangen_op timestamptz not null,
    standen text[] not null,
    reden text,
    constraint gevonden_betaling_kenmerk_geldig check (kenmerk ~ '^[0-9a-f]{32}$'),
    constraint gevonden_betaling_naam_geldig check (btrim(naam) <> ''),
    constraint gevonden_betaling_nummer_geldig check (rekeningnummer ~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{1,30}$'),
    constraint gevonden_betaling_bedrag_geldig check (bedrag > 0),
    constraint gevonden_betaling_standen_geldig check (array_to_string(standen, ' ', '?') in ('aangenomen', 'aangenomen uitgevoerd', 'aangenomen geweigerd',
      'aangenomen uitgevoerd teruggeboekt', 'uitgevoerd', 'uitgevoerd teruggeboekt', 'geweigerd')),
    constraint gevonden_betaling_reden_geldig check (reden is null
      or ('geweigerd' = any (standen) and reden in ('rekeningnummer', 'kenmerk bekend', 'anders')))
  )`,
  `create table if not exists gevonden_betaling_uitkomst (
    kenmerk text primary key references gevonden_betaling (kenmerk),
    aanvraag text,
    actor text not null,
    rol text not null,
    tijdstip timestamptz not null,
    constraint gevonden_betaling_uitkomst_rol_geldig check (rol = 'uitkeringsadministrateur')
  )`,
  // De rol van Inkomen schrijft geen antwoord van het financiële systeem. Vandaar met de rechten van de eigenaar.
  `create or replace function gevonden_betaling_verwerk() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
   declare
     g gevonden_betaling%rowtype;
     oud betaalopdracht%rowtype;
     stand text;
   begin
     if new.aanvraag is null then
       return null;
     end if;
     if not exists (select 1 from inkomensaanvraag a where a.id = new.aanvraag) then
       raise exception 'deze aanvraag is er niet' using errcode = 'check_violation';
     end if;
     select * into g from gevonden_betaling b where b.kenmerk = new.kenmerk;
     select * into oud from betaalopdracht o where o.aanvraag = new.aanvraag and ${m0105.NIET_VERVANGEN};
     if oud.kenmerk is not null then
       perform pg_advisory_xact_lock(hashtextextended('betaling:' || oud.kenmerk, 0));
       select a.soort || coalesce(' ' || a.reden, '') into stand from betaalantwoord a
         where a.kenmerk = oud.kenmerk and a.soort <> 'niet bekend' order by a.volgnummer desc limit 1;
       if stand is null and (exists (select 1 from betaalpoging p where p.kenmerk = oud.kenmerk)
           or not exists (select 1 from betaalvergelijking v where v.kenmerk = oud.kenmerk and v.stop = ${m0105.LAATSTE_STOP})) then
         raise exception 'de betaling van deze aanvraag is nog niet vergeleken (ADR-0049)' using errcode = 'check_violation';
       end if;
       if stand not in ('teruggeboekt', 'geweigerd rekeningnummer') then
         raise exception 'deze aanvraag heeft al een betaling (ADR-0049)' using errcode = 'check_violation';
       end if;
     end if;
     insert into betaalopdracht (kenmerk, aanvraag, besluit, bedrag, naam, vervangt, actor, klaargezet_op) values (g.kenmerk, new.aanvraag,
       coalesce(oud.besluit, (select max(b.volgnummer) from inkomensbesluit b where b.aanvraag = new.aanvraag), 1),
       g.bedrag, g.naam, oud.kenmerk, 'betaler', g.ontvangen_op);
     insert into betaalrekening (kenmerk, volgnummer, rekeningnummer, actor, tijdstip) values (g.kenmerk, 1, g.rekeningnummer, 'betaler', g.ontvangen_op);
     insert into betaalantwoord (kenmerk, volgnummer, poging, soort, reden, ontvangen_op)
       select g.kenmerk, s.nummer, null, s.soort, case when s.soort = 'geweigerd' then g.reden end, l.tijdstip
       from unnest(g.standen) with ordinality as s (soort, nummer), betaallijst l where l.stop = g.stop order by s.nummer;
     insert into betaling_nagegaan (stop, kenmerk, actor, rol, tijdstip) values (g.stop, g.kenmerk, new.actor, new.rol, new.tijdstip);
     return null;
   end
   $$`,
  `create or replace trigger gevonden_betaling_verwerk after insert on gevonden_betaling_uitkomst
     for each row execute function gevonden_betaling_verwerk()`,
  // Een gevonden betaling is al gedaan. Of er nu een besluit is, en welk rekeningnummer nu geldt, doet er dan niet toe.
  `create or replace function betaling_gekoppeld(welk text) returns boolean language sql stable set search_path = public, pg_temp as $$
     select exists (select 1 from gevonden_betaling_uitkomst u where u.kenmerk = welk and u.aanvraag is not null)
   $$`,
  `create or replace trigger betaalopdracht_bewaak before insert on betaalopdracht
     for each row when (not betaling_gekoppeld(new.kenmerk)) execute function betaalopdracht_bewaak()`,
  `create or replace trigger betaalrekening_bewaak before insert on betaalrekening
     for each row when (not betaling_gekoppeld(new.kenmerk)) execute function betaalrekening_bewaak()`,
  m0105.hervattingBewaak(NIET_GELEZEN),
  `create or replace function betaalhervatting_na_koppelen() returns trigger language plpgsql set search_path = public, pg_temp as $$
   begin
     if exists (select 1 from gevonden_betaling g where not exists (select 1 from gevonden_betaling_uitkomst u where u.kenmerk = g.kenmerk)) then
       raise exception 'nog niet elke gevonden betaling heeft een uitkomst (ADR-0049)' using errcode = 'check_violation';
     end if;
     return new;
   end
   $$`,
  `create or replace trigger betaalhervatting_na_koppelen before insert on betaalhervatting
     for each row execute function betaalhervatting_na_koppelen()`,
  // Voor de waarschuwing bij een nieuwe opdracht naar hetzelfde nummer. Na een teruggave of een weigering om het nummer is het geld zeker niet bij de inwoner.
  `create or replace view betaling_zonder_aanvraag as
    select g.kenmerk, g.rekeningnummer from gevonden_betaling g
    where ${NIET_GEKOPPELD} and not 'teruggeboekt' = any (g.standen) and g.reden is distinct from 'rekeningnummer'`,
  `create or replace view betaallijst_te_lezen with (security_barrier = true) as
    select s.id as stop, s.sinds from betaalstop s
    where not s.journaal_bekend and not exists (select 1 from betaallijst l where l.stop = s.id)
      and not exists (select 1 from betaalhervatting h where h.stop = s.id)`,
  `create or replace view bekend_betaalkenmerk with (security_barrier = true) as
    select o.kenmerk from betaalopdracht o union select g.kenmerk from gevonden_betaling g`,
  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select on betaallijst, gevonden_betaling, gevonden_betaling_uitkomst, betaling_zonder_aanvraag to %I', 'inkomen_' || gemeente);
     execute format('grant insert on gevonden_betaling_uitkomst to %I', 'inkomen_' || gemeente);
     execute format('grant select on betaallijst_te_lezen, bekend_betaalkenmerk to %I', 'betaler_' || gemeente);
     execute format('grant insert on betaallijst, gevonden_betaling to %I', 'betaler_' || gemeente);
   end
   $$`,
] as const;

// Zonder de lijst weet niemand meer wat er is betaald.
const STAPPEN_DOWN = [
  `do $$
   begin
     if to_regclass('public.betaallijst') is not null then
       if exists (select 1 from betaallijst) then
         raise exception 'er is een lijst van het financiële systeem gelezen; die gaat niet weg (ADR-0049)';
       end if;
     end if;
   end
   $$`,
  `create or replace trigger betaalopdracht_bewaak before insert on betaalopdracht
     for each row execute function betaalopdracht_bewaak()`,
  `create or replace trigger betaalrekening_bewaak before insert on betaalrekening
     for each row execute function betaalrekening_bewaak()`,
  `drop trigger if exists betaalhervatting_na_koppelen on betaalhervatting`,
  `drop view if exists bekend_betaalkenmerk, betaallijst_te_lezen, betaling_zonder_aanvraag`,
  `drop table if exists gevonden_betaling_uitkomst, gevonden_betaling, betaallijst`,
  `drop function if exists betaalhervatting_na_koppelen(), betaling_gekoppeld(text), gevonden_betaling_verwerk()`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

/** De toets op hervatten van 0105 komt terug door die nog een keer te draaien: ze is herhaalbaar. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
  await m0105.up(db);
}
