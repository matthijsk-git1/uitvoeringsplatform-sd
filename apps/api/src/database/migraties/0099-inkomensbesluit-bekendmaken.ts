import { type Kysely, sql } from 'kysely';

// Een besluit over bijzondere bijstand bekendmaken, en later alsnog instemmen met het portaal (R-060 en R-068 in docs/context/inkomen/regels.md; B-007
// art. 2:8, 3:41 en 6:8; ADR-0031, ADR-0047).
//
// - `inkomensbekendmaking`: hoogstens één per besluit, via het portaal of per post. Per post is `bekendgemaakt_op` de dag van verzending. Nooit vóór de
//   dagtekening en nooit in de toekomst.
// - `inkomensbericht`: ook de soort `besluit`, één per besluit in de reeks. Zo'n bericht hoort bij een bekendmaking via het portaal.
// - `inkomensinstemming`: later alsnog, hoogstens één per aanvraag. `inkomensaanvraag.instemming_portaal_op` blijft wat de inwoner bij het aanvragen koos.
// - Alleen `inkomen_<gemeente>` leest en voegt toe; niemand wijzigt of verwijdert.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const OUDE_SOORTEN = `'ontvangstbevestiging', 'aanvulling gevraagd'`;

const STAPPEN_UP = [
  `create table if not exists inkomensinstemming (
    aanvraag text primary key references inkomensaanvraag (id),
    tijdstip timestamptz not null
  )`,
  `create table if not exists inkomensbekendmaking (
    aanvraag text not null,
    volgnummer integer not null,
    kanaal text not null,
    bekendgemaakt_op date not null,
    bezwaar_tot date not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint inkomensbekendmaking_pkey primary key (aanvraag, volgnummer),
    constraint inkomensbekendmaking_van_besluit foreign key (aanvraag, volgnummer) references inkomensbesluit (aanvraag, volgnummer),
    constraint inkomensbekendmaking_per_kanaal unique (aanvraag, volgnummer, kanaal),
    constraint inkomensbekendmaking_kanaal_geldig check (case kanaal
      when 'portaal' then bekendgemaakt_op = (tijdstip at time zone 'Europe/Amsterdam')::date
      when 'post' then bekendgemaakt_op <= (tijdstip at time zone 'Europe/Amsterdam')::date
      else false end),
    constraint inkomensbekendmaking_zes_weken_bezwaar check (bezwaar_tot >= bekendgemaakt_op + 42)
  )`,
  `create or replace function inkomensbekendmaking_bewaak() returns trigger language plpgsql set search_path = public, pg_temp as $$
   begin
     if exists (select 1 from inkomensbesluit b
         where b.aanvraag = new.aanvraag and b.volgnummer = new.volgnummer and new.bekendgemaakt_op < b.dagtekening) then
       raise exception 'een besluit is niet bekendgemaakt voordat het is vastgesteld' using errcode = 'check_violation';
     end if;
     if new.kanaal = 'portaal'
       and not exists (select 1 from inkomensaanvraag a where a.id = new.aanvraag and a.instemming_portaal_op is not null)
       and not exists (select 1 from inkomensinstemming i where i.aanvraag = new.aanvraag) then
       raise exception 'zonder instemming gaat een besluit niet via het portaal (Awb 2:8)' using errcode = 'check_violation';
     end if;
     return new;
   end
   $$`,
  `create or replace trigger inkomensbekendmaking_bewaak before insert on inkomensbekendmaking
     for each row execute function inkomensbekendmaking_bewaak()`,
  `alter table inkomensbericht add column if not exists besluit integer`,
  `alter table inkomensbericht add column if not exists kanaal text generated always as
     (case when besluit is null then null else 'portaal' end) stored`,
  `alter table inkomensbericht drop constraint if exists inkomensbericht_van_bekendmaking`,
  `alter table inkomensbericht add constraint inkomensbericht_van_bekendmaking
     foreign key (aanvraag, besluit, kanaal) references inkomensbekendmaking (aanvraag, volgnummer, kanaal)`,
  `alter table inkomensbericht drop constraint if exists inkomensbericht_soort_geldig`,
  `alter table inkomensbericht add constraint inkomensbericht_soort_geldig
     check (soort in (${OUDE_SOORTEN}, 'besluit') and (soort = 'besluit') = (besluit is not null))`,
  `alter table inkomensbericht drop constraint if exists inkomensbericht_een_per_soort`,
  `alter table inkomensbericht add constraint inkomensbericht_een_per_soort unique nulls not distinct (aanvraag, soort, besluit)`,
  `do $$
   begin
     execute format('grant select, insert on inkomensinstemming, inkomensbekendmaking to %I',
       'inkomen_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
] as const;

// Een bekendmaking en een instemming zijn bewijs: terug kan alleen zolang ze er niet zijn.
const STAPPEN_DOWN = [
  `do $$
   begin
     if to_regclass('public.inkomensbekendmaking') is not null then
       if exists (select 1 from inkomensbekendmaking) or exists (select 1 from inkomensinstemming) then
         raise exception 'er is een besluit over bijzondere bijstand bekendgemaakt of later ingestemd; de tabellen gaan niet weg (ADR-0031)';
       end if;
     end if;
   end
   $$`,
  `alter table inkomensbericht drop constraint if exists inkomensbericht_soort_geldig`,
  `alter table inkomensbericht drop constraint if exists inkomensbericht_een_per_soort`,
  `alter table inkomensbericht drop constraint if exists inkomensbericht_van_bekendmaking`,
  `alter table inkomensbericht drop column if exists kanaal`,
  `alter table inkomensbericht drop column if exists besluit`,
  `alter table inkomensbericht add constraint inkomensbericht_soort_geldig check (soort in (${OUDE_SOORTEN}))`,
  `alter table inkomensbericht add constraint inkomensbericht_een_per_soort unique (aanvraag, soort)`,
  `drop table if exists inkomensbekendmaking, inkomensinstemming`,
  `drop function if exists inkomensbekendmaking_bewaak()`,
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
