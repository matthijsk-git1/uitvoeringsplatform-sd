import { type Kysely, sql } from 'kysely';

// De draagkracht van een inwoner per periode (R-065 in docs/context/inkomen/regels.md; ADR-0048, aanvulling 2026-12-26).
//
// - `draagkrachtperiode`: de eerste en de laatste dag, per inwoner. Twee perioden van dezelfde inwoner overlappen nooit.
// - `draagkrachtvaststelling`: het bedrag, en de berekening waar het uit komt. Een volgende is altijd lager en noemt waarom; hoger gaat nooit.
// - `draagkrachtverbruik`: wat een vastgesteld besluit ervan verbruikte. Regel 0 zijn de kosten van de aanvraag zelf, en die is nooit hoger dan wat er over
//   is. De andere regels zijn bijzondere kosten die de consulent opgaf, met waar ze uit blijken.
// - `inkomensberekening_draagkracht`: de vaststelling en het eerdere verbruik waarmee een berekening rekende, zodat ze na te rekenen blijft (V-I7).
// - De database bewaakt dit zelf, met een lock per inwoner: twee besluiten tegelijk zien elkaars verbruik (V-I22).
// - Alleen `inkomen_<gemeente>` leest en voegt toe; niemand wijzigt of verwijdert. De vernietiger leest alleen de kolom met de persoon, zoals bij
//   `inkomensaanvraag` (R-071).
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const TABELLEN = 'inkomensberekening_draagkracht, draagkrachtverbruik, draagkrachtvaststelling, draagkrachtperiode';

const STAPPEN_UP = [
  // Zo hoort elke rij hieronder bij de inwoner van haar aanvraag.
  `create unique index if not exists inkomensaanvraag_met_persoon on inkomensaanvraag (id, persoon)`,
  `create table if not exists draagkrachtperiode (
    persoon text not null references persoon (id),
    vanaf date not null,
    tot_en_met date not null,
    constraint draagkrachtperiode_pkey primary key (persoon, vanaf),
    constraint draagkrachtperiode_hele_maanden
      check (extract(day from vanaf) = 1 and extract(day from tot_en_met + 1) = 1 and tot_en_met > vanaf)
  )`,
  `create table if not exists draagkrachtvaststelling (
    persoon text not null,
    vanaf date not null,
    volgnummer integer not null,
    bedrag integer not null,
    reden text,
    aanvraag text not null,
    berekening integer not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint draagkrachtvaststelling_pkey primary key (persoon, vanaf, volgnummer),
    constraint draagkrachtvaststelling_in_periode foreign key (persoon, vanaf) references draagkrachtperiode (persoon, vanaf),
    constraint draagkrachtvaststelling_van_de_inwoner foreign key (aanvraag, persoon) references inkomensaanvraag (id, persoon),
    constraint draagkrachtvaststelling_uit_berekening
      foreign key (aanvraag, berekening) references inkomensberekening (aanvraag, volgnummer),
    constraint draagkrachtvaststelling_bedrag_geldig check (volgnummer >= 1 and bedrag >= 0),
    constraint draagkrachtvaststelling_reden_geldig
      check ((volgnummer = 1) = (reden is null) and btrim(reden) <> '' and length(reden) <= 500)
  )`,
  `create table if not exists draagkrachtverbruik (
    aanvraag text not null,
    besluit integer not null,
    nummer integer not null,
    persoon text not null,
    vanaf date not null,
    bedrag integer not null,
    herkomst text,
    constraint draagkrachtverbruik_pkey primary key (aanvraag, besluit, nummer),
    constraint draagkrachtverbruik_bij_besluit foreign key (aanvraag, besluit) references inkomensbesluit (aanvraag, volgnummer),
    constraint draagkrachtverbruik_in_periode foreign key (persoon, vanaf) references draagkrachtperiode (persoon, vanaf),
    constraint draagkrachtverbruik_van_de_inwoner foreign key (aanvraag, persoon) references inkomensaanvraag (id, persoon),
    constraint draagkrachtverbruik_bedrag_geldig check (nummer >= 0 and bedrag >= 0),
    constraint draagkrachtverbruik_herkomst_geldig
      check ((nummer = 0) = (herkomst is null) and btrim(herkomst) <> '' and length(herkomst) <= 500)
  )`,
  `create index if not exists draagkrachtverbruik_periode on draagkrachtverbruik (persoon, vanaf)`,
  `create table if not exists inkomensberekening_draagkracht (
    aanvraag text not null,
    berekening integer not null,
    persoon text not null,
    vanaf date not null,
    vaststelling integer not null,
    verbruikt integer not null,
    verlaging text,
    constraint inkomensberekening_draagkracht_pkey primary key (aanvraag, berekening),
    constraint inkomensberekening_draagkracht_bij_berekening
      foreign key (aanvraag, berekening) references inkomensberekening (aanvraag, volgnummer),
    constraint inkomensberekening_draagkracht_van_de_inwoner
      foreign key (aanvraag, persoon) references inkomensaanvraag (id, persoon),
    constraint inkomensberekening_draagkracht_bij_vaststelling
      foreign key (persoon, vanaf, vaststelling) references draagkrachtvaststelling (persoon, vanaf, volgnummer),
    constraint inkomensberekening_draagkracht_verbruikt_geldig check (verbruikt >= 0),
    constraint inkomensberekening_draagkracht_verlaging_geldig check (btrim(verlaging) <> '' and length(verlaging) <= 500)
  )`,
  // De sleutel van de lock is die van `vergrendelInwoner` in `inkomenswerk-opslag.ts`.
  `create or replace function draagkracht_bewaak() returns trigger language plpgsql set search_path = public, pg_temp as $$
   declare
     over bigint;
   begin
     perform pg_advisory_xact_lock(hashtextextended('inkomensinwoner:' || new.persoon, 0));
     if tg_table_name = 'draagkrachtperiode' then
       if exists (select 1 from draagkrachtperiode p
           where p.persoon = new.persoon and p.vanaf <= new.tot_en_met and new.vanaf <= p.tot_en_met) then
         raise exception 'deze periode overlapt een andere van dezelfde inwoner (R-065)' using errcode = 'exclusion_violation';
       end if;
     elsif tg_table_name = 'draagkrachtvaststelling' then
       if new.volgnummer > 1 and not exists (select 1 from draagkrachtvaststelling v
           where v.persoon = new.persoon and v.vanaf = new.vanaf and v.volgnummer = new.volgnummer - 1 and v.bedrag > new.bedrag) then
         raise exception 'binnen een periode gaat de draagkracht alleen omlaag (R-065)' using errcode = 'check_violation';
       end if;
     elsif new.nummer = 0 then
       select v.bedrag - (select coalesce(sum(g.bedrag), 0) from draagkrachtverbruik g where g.persoon = new.persoon and g.vanaf = new.vanaf)
         into over from draagkrachtvaststelling v
         where v.persoon = new.persoon and v.vanaf = new.vanaf order by v.volgnummer desc limit 1;
       if over is null or new.bedrag > greatest(over, 0) then
         raise exception 'er is minder draagkracht over dan dit besluit verbruikt (R-065)' using errcode = 'check_violation';
       end if;
     end if;
     return new;
   end
   $$`,
  ...['draagkrachtperiode', 'draagkrachtvaststelling', 'draagkrachtverbruik'].map(
    (tabel) => `create or replace trigger ${tabel}_bewaak before insert on ${tabel}
     for each row execute function draagkracht_bewaak()`,
  ),
  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select, insert on ${TABELLEN} to %I', 'inkomen_' || gemeente);
     execute format('grant select (persoon) on draagkrachtperiode to %I', 'vernietiger_' || gemeente);
   end
   $$`,
] as const;

const STAPPEN_DOWN = [
  `do $$
   begin
     if to_regclass('public.draagkrachtperiode') is not null then
       if exists (select 1 from draagkrachtperiode) then
         raise exception 'er is draagkracht van een inwoner vastgesteld; de tabellen gaan niet weg (ADR-0048)';
       end if;
     end if;
   end
   $$`,
  `drop table if exists ${TABELLEN}`,
  `drop function if exists draagkracht_bewaak()`,
  `drop index if exists inkomensaanvraag_met_persoon`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

// Terug kan alleen zolang er niets is vastgesteld.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
}
