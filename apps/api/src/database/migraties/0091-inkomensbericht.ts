import { type Kysely, sql } from 'kysely';

// Berichten van Inkomen in het portaal, en de kennisgeving erbij (R-060 in docs/context/inkomen/regels.md; ADR-0031; ADR-0050). Zoals 0049 en 0050
// voor Jeugd, met een verschil: het bericht is altijd voor wie de aanvraag deed, dus staat er geen persoon in en hoeft de kennisgever niets te toetsen.
//
// - `inkomensbericht`: een momentopname die nooit verandert, hoogstens één per soort bij een aanvraag. `datum` is de datum die de mail noemt.
//   Alleen `inkomen_<gemeente>` leest en voegt toe.
// - `inkomenskennisgeving`: elke poging van de kennisgever; alleen toevoegen, en hoogstens één afgeronde per bericht.
// - `inkomensbericht_voor_kennisgeving`: de berichten zonder afgeronde poging, zonder de inhoud en zonder de aanvraag. De rol
//   kennisgever_<gemeente> leest de view en niet de tabellen eronder (ADR-0050: wie en wanneer, zonder inhoud).
//
// Up weigert als de rol van Inkomen ontbreekt, zoals 0086. Herhaalbaar en zonder eigen transactie (LES-0014).

const STAPPEN_UP = [
  `create table if not exists inkomensbericht (
    id text primary key,
    aanvraag text not null references inkomensaanvraag (id),
    soort text not null,
    inhoud jsonb not null,
    datum date not null,
    toegankelijk_op timestamptz not null,
    constraint inkomensbericht_een_per_soort unique (aanvraag, soort),
    constraint inkomensbericht_soort_geldig check (soort in ('ontvangstbevestiging')),
    constraint inkomensbericht_inhoud_is_object check (jsonb_typeof(inhoud) = 'object')
  )`,
  `create table if not exists inkomenskennisgeving (
    id text primary key default gen_random_uuid()::text,
    bericht text not null references inkomensbericht (id),
    tijdstip timestamptz not null,
    uitkomst text not null,
    reden text,
    voorkeur text references kennisgevingvoorkeur (id),
    constraint inkomenskennisgeving_uitkomst_geldig check (coalesce(
      (uitkomst = 'verstuurd' and reden is null and voorkeur is not null)
      or (uitkomst = 'mislukt' and reden = 'mailserver' and voorkeur is not null)
      or (uitkomst = 'niet verstuurd' and reden in ('geen adres', 'afgemeld', 'opnieuw instellen')), false))
  )`,
  `create index if not exists inkomenskennisgeving_bericht on inkomenskennisgeving (bericht, tijdstip)`,
  `create unique index if not exists inkomenskennisgeving_afgerond on inkomenskennisgeving (bericht) where uitkomst <> 'mislukt'`,
  `create or replace view inkomensbericht_voor_kennisgeving with (security_barrier = true) as
    select b.id, a.persoon, b.soort, b.datum, b.toegankelijk_op
    from inkomensbericht b
    join inkomensaanvraag a on a.id = b.aanvraag
    where not exists (select 1 from inkomenskennisgeving k where k.bericht = b.id and k.uitkomst <> 'mislukt')`,
  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
     inkomen text := 'inkomen_' || gemeente;
   begin
     if not exists (select from pg_roles where rolname = inkomen) then
       raise exception 'rol % ontbreekt: draai eerst het commando "rollen --voer-uit" van de API (ADR-0050)', inkomen;
     end if;
     execute format('grant select, insert on inkomensbericht to %I', inkomen);
     execute format('grant select on inkomensbericht_voor_kennisgeving to %I', 'kennisgever_' || gemeente);
     execute format('grant select, insert on inkomenskennisgeving to %I', 'kennisgever_' || gemeente);
   end
   $$`,
] as const;

// Een bericht en een poging zijn bewijs (Awb 2:10): terug kan alleen zolang er geen bericht is.
const STAPPEN_DOWN = [
  `do $$
   begin
     if to_regclass('public.inkomensbericht') is not null then
       if exists (select 1 from inkomensbericht) then
         raise exception 'er zijn berichten van Inkomen; de tabellen gaan niet weg (ADR-0031)';
       end if;
     end if;
   end
   $$`,
  `drop view if exists inkomensbericht_voor_kennisgeving`,
  `drop table if exists inkomenskennisgeving`,
  `drop table if exists inkomensbericht`,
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
