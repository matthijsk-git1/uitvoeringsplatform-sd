import { type Kysely, sql } from 'kysely';

// De wijk bij een adres (R-081 in docs/context/wmo-melding/regels.md; ADR-0027, aanvulling 2026-12-29; akkoord van Matthijs op 2026-12-29).
//
// - `wijk` en `adreswijk`: de tabel van het CBS (B-108) voor deze gemeente, met per postcode en huisnummer de wijk en de buurt. Het commando `wijken`
//   vervangt haar als geheel, met de beheerrol. Een wijk die uit de tabel verdwijnt, blijft staan als `vervallen`: een melding kan haar nog noemen.
// - `wijktabel`: elke keer dat iemand haar inlas, met de peildatum en het aantal adressen. Groeit alleen.
// - Openbare gegevens over adressen, niet over personen. De app-rol leest ze alleen; de andere rollen hebben ze niet nodig.
// - `melding.wijkuitkomst`: wat het opzoeken opleverde. Leeg is: nog niet gezocht. Een melding van vóór deze migratie krijgt `niet bepaald`, zodat de ronde
//   die meldingen alsnog verdeelt (AUD-045) haar niet oppakt: een lopende zaak blijft zoals ze is. Staat er een uitkomst, dan verandert een trigger de
//   wijk niet meer, van niemand: ze zegt waarom de melding bij een team kwam.
//
// Terug gooit de tabel en de uitkomst weg; de wijkcode op een melding blijft staan. Herhaalbaar en zonder eigen transactie (LES-0014).

const OPDRACHTEN = [
  `create table if not exists wijk (
     code text primary key,
     naam text not null,
     vervallen boolean not null default false,
     constraint wijk_code_geldig check (code ~ '^[0-9]{4}[0-9A-Z]{2}$'),
     constraint wijk_naam_gevuld check (naam <> '')
   )`,
  `create table if not exists adreswijk (
     postcode text not null,
     huisnummer integer not null,
     wijkcode text not null references wijk (code),
     buurtcode text not null,
     primary key (postcode, huisnummer),
     constraint adreswijk_postcode_geldig check (postcode ~ '^[1-9][0-9]{3}[A-Z]{2}$'),
     constraint adreswijk_huisnummer_geldig check (huisnummer between 1 and 99999),
     constraint adreswijk_buurt_in_wijk check (buurtcode ~ '^[0-9]{4}[0-9A-Z]{4}$' and left(buurtcode, 6) = wijkcode)
   )`,
  // Een verwijzing controleren, zoals bij het vervangen, zoekt op wijkcode.
  `create index if not exists adreswijk_wijkcode on adreswijk (wijkcode)`,
  `create table if not exists wijktabel (
     id bigint generated always as identity primary key,
     peildatum date not null,
     adressen integer not null,
     ingelezen_op timestamptz not null default now(),
     ingelezen_door text not null default session_user,
     constraint wijktabel_adressen_positief check (adressen > 0)
   )`,
  `create or replace function wijktabel_groeit_alleen() returns trigger
   language plpgsql
   set search_path = pg_catalog, public
   as $$
   begin
     raise exception '% op %: elke keer inlezen is een nieuwe rij (R-081)', tg_op, tg_table_name;
   end
   $$`,
  `create or replace trigger wijktabel_groeit_alleen before update or delete on wijktabel
     for each row execute function wijktabel_groeit_alleen()`,

  `alter table melding add column if not exists wijkuitkomst text`,
  `drop trigger if exists melding_wijk_ligt_vast on melding`,
  `update melding set wijkuitkomst = case when wijkcode is null then 'niet bepaald' else 'gevonden' end where wijkuitkomst is null`,
  `alter table melding drop constraint if exists melding_wijkuitkomst_geldig`,
  `alter table melding add constraint melding_wijkuitkomst_geldig check (
     wijkuitkomst in ('gevonden', 'geen adres', 'adres niet in de tabel', 'geen wijktabel', 'niet bepaald')
     and (wijkuitkomst = 'gevonden') = (wijkcode is not null))`,
  `create or replace function melding_wijk_ligt_vast() returns trigger
   language plpgsql
   set search_path = pg_catalog, public
   as $$
   begin
     raise exception 'de wijk van melding % ligt vast (R-081)', old.id;
   end
   $$`,
  `create or replace trigger melding_wijk_ligt_vast before update of wijkcode, wijkuitkomst on melding
     for each row when (coalesce(old.wijkuitkomst, old.wijkcode) is not null
       and (old.wijkcode, old.wijkuitkomst) is distinct from (new.wijkcode, new.wijkuitkomst))
     execute function melding_wijk_ligt_vast()`,

  `do $$
   declare
     app text := 'app_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select on wijk, adreswijk, wijktabel to %I', app);
     execute format('grant update (wijkcode, wijkuitkomst) on melding to %I', app);
   end
   $$`,
];

const TERUG = [
  `do $$
   begin
     execute format('revoke update (wijkcode) on melding from %I', 'app_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
  `drop trigger if exists melding_wijk_ligt_vast on melding`,
  `drop function if exists melding_wijk_ligt_vast()`,
  `alter table melding drop constraint if exists melding_wijkuitkomst_geldig`,
  `alter table melding drop column if exists wijkuitkomst`,
  `drop table if exists wijktabel`,
  `drop function if exists wijktabel_groeit_alleen()`,
  `drop table if exists adreswijk`,
  `drop table if exists wijk`,
];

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
