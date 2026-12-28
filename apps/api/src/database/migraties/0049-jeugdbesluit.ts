import { type Kysely, sql } from 'kysely';

// Het besluit bij een aanvraag jeugdhulp en de berichten voor de ouder (R-037, R-043 en R-047 in docs/context/jeugd/regels.md;
// ADR-0031, aanvulling 2026-12-22; ADR-0042).
//
// - `jeugdwoonplaats`: in welke gemeente het kind zijn woonplaats heeft, en op welke grond (R-047); de laatste rij telt.
// - `jeugdproduct`: per voorziening van Jeugd de aanbieders met de productcategorie (B-062) en een eigen productcode. Alleen de
//   beheerrol schrijft. De aanbieders zelf staan in `aanbieder` (0032), voor beide domeinen.
// - `jeugdbesluitconcept`: elke keer opslaan een versie; het hoogste nummer geldt. Leeg mag.
// - `jeugdaanbieding`: precies welke versie van het concept en van de beoordeling ter vaststelling is aangeboden.
// - `jeugdbesluit`: hoogstens één per aanvraag, met de tekst als momentopname.
// - `jeugdbericht`: een momentopname voor de aanvrager; hoogstens één per soort bij een aanvraag. `datum` is de datum die de
//   mail noemt: tot wanneer de gemeente beslist, of tot wanneer bezwaar kan.
// - `jeugdtaakafsluiting`: de consulent sloot een taak af; de taak zelf wordt afgeleid (ADR-0029).
// - De app-rol leest en voegt toe; geen andere rol heeft hier rechten.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const EENHEDEN = `'minuut', 'uur', 'etmaal', 'dagdeel', 'stuks (output)', 'euro', 'stuks (inspanning)'`;
const FREQUENTIES = `'per dag', 'per week', 'per maand', 'totaal'`;

const OPDRACHTEN = [
  `create table if not exists jeugdwoonplaats (
    aanvraag text not null references jeugdaanvraag (id),
    nummer integer not null,
    uitkomst text not null,
    grond text not null,
    actor text not null,
    tijdstip timestamptz not null,
    primary key (aanvraag, nummer),
    constraint jeugdwoonplaats_nummer_geldig check (nummer >= 1),
    constraint jeugdwoonplaats_uitkomst_geldig check (uitkomst in ('in deze gemeente', 'in een andere gemeente')),
    constraint jeugdwoonplaats_grond_geldig check (grond in ('woonadres', 'woonadres voor het verblijf',
      'inschrijving van de moeder bij de geboorte', 'werkelijk verblijf'))
  )`,
  `create table if not exists jeugdproduct (
    voorziening text not null,
    aanbieder text not null references aanbieder (id),
    categorie text not null,
    code text not null,
    primary key (voorziening, aanbieder),
    constraint jeugdproduct_voorziening_geldig check (voorziening in ('jeugdhulp-ambulant')),
    constraint jeugdproduct_categorie_geldig check (categorie ~ '^[0-9]{2}$'),
    constraint jeugdproduct_code_geldig check (code ~ '^[A-Za-z0-9]{1,5}$')
  )`,
  // Synthetisch: ambulante jeugdhulp is productcategorie 45 (B-062); de code is verzonnen.
  `insert into jeugdproduct (voorziening, aanbieder, categorie, code)
   select 'jeugdhulp-ambulant', p.aanbieder, '45', p.code
   from (values ('aanbieder-vlietdorp', 'VJ45'), ('aanbieder-heuvelstad', 'HJ45')) as p (aanbieder, code)
   join aanbieder a on a.id = p.aanbieder
   on conflict do nothing`,
  `create table if not exists jeugdbesluitconcept (
    aanvraag text not null references jeugdaanvraag (id),
    versie integer not null,
    aanbieder text references aanbieder (id),
    motivering text,
    ingangsdatum date,
    einddatum date,
    omvang_volume integer,
    omvang_eenheid text,
    omvang_frequentie text,
    actor text not null,
    tijdstip timestamptz not null,
    primary key (aanvraag, versie),
    constraint jeugdbesluitconcept_versie_geldig check (versie >= 1),
    constraint jeugdbesluitconcept_motivering_kort check (char_length(motivering) <= 10000),
    constraint jeugdbesluitconcept_einde_na_ingang check (einddatum >= ingangsdatum),
    constraint jeugdbesluitconcept_volume_geldig check (omvang_volume between 1 and 9999),
    constraint jeugdbesluitconcept_eenheid_geldig check (omvang_eenheid in (${EENHEDEN})),
    constraint jeugdbesluitconcept_frequentie_geldig check (omvang_frequentie in (${FREQUENTIES}))
  )`,
  `create table if not exists jeugdaanbieding (
    aanvraag text not null,
    concept integer not null,
    beoordeling integer not null,
    actor text not null,
    tijdstip timestamptz not null,
    primary key (aanvraag, concept, beoordeling),
    constraint jeugdaanbieding_concept_bestaat
      foreign key (aanvraag, concept) references jeugdbesluitconcept (aanvraag, versie),
    constraint jeugdaanbieding_beoordeling_bestaat
      foreign key (aanvraag, beoordeling) references jeugdbeoordeling (aanvraag, versie)
  )`,
  `create table if not exists jeugdbesluit (
    aanvraag text primary key references jeugdaanvraag (id),
    concept integer not null,
    inhoud jsonb not null,
    dagtekening date not null,
    bekendgemaakt_op timestamptz not null,
    vastgesteld_door text not null,
    constraint jeugdbesluit_concept_bestaat
      foreign key (aanvraag, concept) references jeugdbesluitconcept (aanvraag, versie),
    constraint jeugdbesluit_inhoud_is_object check (jsonb_typeof(inhoud) = 'object'),
    constraint jeugdbesluit_dagtekening_klopt
      check (dagtekening = (bekendgemaakt_op at time zone 'Europe/Amsterdam')::date)
  )`,
  `create table if not exists jeugdbericht (
    id text primary key,
    aanvraag text not null references jeugdaanvraag (id),
    persoon text not null references persoon (id),
    soort text not null,
    inhoud jsonb not null,
    datum date not null,
    toegankelijk_op timestamptz not null,
    constraint jeugdbericht_een_per_soort unique (aanvraag, soort),
    constraint jeugdbericht_soort_geldig check (soort in ('ontvangstbevestiging', 'besluit')),
    constraint jeugdbericht_inhoud_is_object check (jsonb_typeof(inhoud) = 'object')
  )`,
  `create index if not exists jeugdbericht_persoon on jeugdbericht (persoon)`,
  `create table if not exists jeugdtaakafsluiting (
    aanvraag text not null references jeugdaanvraag (id),
    taak text not null,
    tijdstip timestamptz not null,
    actor text not null,
    primary key (aanvraag, taak, tijdstip),
    constraint jeugdtaakafsluiting_taak_geldig
      check (taak in ('bevoegdheid veranderd', 'bekendmaking aan de andere ouder'))
  )`,
  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select on jeugdproduct to %I', 'app_' || gemeente);
     execute format('grant select, insert on jeugdbesluitconcept, jeugdaanbieding, jeugdbesluit, jeugdbericht,
       jeugdtaakafsluiting, jeugdwoonplaats to %I', 'app_' || gemeente);
     -- Het vernietigen van een Wmo-zaak kijkt of Jeugd de persoon nog kent (0045).
     execute format('grant select (persoon) on jeugdbericht to %I', 'vernietiger_' || gemeente);
   end
   $$`,
] as const;

// Terug kan alleen zolang er niets is vastgelegd; dat zou anders stil verdwijnen.
const TERUG = [
  `do $$
   begin
     if to_regclass('public.jeugdwoonplaats') is not null and to_regclass('public.jeugdbericht') is not null then
       if exists (select 1 from jeugdwoonplaats) or exists (select 1 from jeugdbesluitconcept)
         or exists (select 1 from jeugdbericht) then
         raise exception 'er is een besluit of een bericht bij een aanvraag jeugdhulp; de tabellen gaan niet weg';
       end if;
     end if;
   end
   $$`,
  `drop table if exists jeugdtaakafsluiting`,
  `drop table if exists jeugdbericht`,
  `drop table if exists jeugdbesluit`,
  `drop table if exists jeugdaanbieding`,
  `drop table if exists jeugdbesluitconcept`,
  `drop table if exists jeugdproduct`,
  `drop table if exists jeugdwoonplaats`,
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
