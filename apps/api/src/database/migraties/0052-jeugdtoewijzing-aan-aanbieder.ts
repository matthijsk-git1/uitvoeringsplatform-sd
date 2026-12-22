import { type Kysely, sql } from 'kysely';

// De toewijzing van jeugdhulp aan de aanbieder en de uitgaande wachtrij van Jeugd (R-044 en R-045 in
// docs/context/jeugd/regels.md; ADR-0044, optie 2A: eigen tabellen per domein). Zoals 0032 tot en met 0034 voor de Wmo.
//
// - `jeugdbesluitconcept` krijgt twee velden: waarom de toewijzing niet via het berichtenverkeer gaat (B-061 OP003), en een
//   telefoonnummer van de ouder als de consulent dat het juiste contactgegeven vindt (OP130).
// - `jeugdaanbiedertoewijzing`: hoogstens één per besluit, met een nummer uit een eigen reeks (B-061 TR332).
// - `jeugduitgaandbericht`: de JW301 als momentopname. De app-rol leest de XML niet terug: die noemt een kind.
// - `jeugdverzendpoging` en `jeugdretourbericht`: hoogstens één keer aangenomen, en hoogstens één retourbericht (IV028).
// - `jeugdtoewijzingstaak`: waarom de toewijzing een mens nodig heeft, met een reden uit een vaste lijst. Of de taak nog
//   openstaat, wordt afgeleid (ADR-0029).
// - `jeugdketen_aanwijzing`: wat de nagebootste keten doet; alleen de beheerrol schrijft (zoals 0033).
// - `jeugdbericht_te_verzenden`: wat de verzender nodig heeft om vlak voor een poging het gezag te toetsen (R-039). Is het
//   bericht aangenomen, dan staat het er niet meer in, en leest de verzender ook de BSN's niet meer.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const EENHEDEN = `'minuut', 'uur', 'etmaal', 'dagdeel', 'stuks (output)', 'euro', 'stuks (inspanning)'`;
const FREQUENTIES = `'per dag', 'per week', 'per maand', 'totaal'`;

const OPDRACHTEN = [
  `alter table jeugdbesluitconcept add column if not exists reden_niet_via_berichtenverkeer text`,
  `alter table jeugdbesluitconcept add column if not exists telefoon_ouder text`,
  `alter table jeugdbesluitconcept drop constraint if exists jeugdbesluitconcept_reden_geldig`,
  `alter table jeugdbesluitconcept add constraint jeugdbesluitconcept_reden_geldig
    check (char_length(btrim(reden_niet_via_berichtenverkeer)) between 1 and 500)`,
  `alter table jeugdbesluitconcept drop constraint if exists jeugdbesluitconcept_telefoon_geldig`,
  `alter table jeugdbesluitconcept add constraint jeugdbesluitconcept_telefoon_geldig
    check (telefoon_ouder ~ '^0[1-9][0-9]{8}$')`,
  `alter table jeugdtaakafsluiting drop constraint if exists jeugdtaakafsluiting_taak_geldig`,
  `alter table jeugdtaakafsluiting add constraint jeugdtaakafsluiting_taak_geldig
    check (taak in ('bevoegdheid veranderd', 'bekendmaking aan de andere ouder', 'toewijzing'))`,
  `create sequence if not exists jeugdtoewijzingsnummer_reeks as bigint minvalue 1 maxvalue 999999999 no cycle`,
  `create sequence if not exists jeugdberichtidentificatie_reeks as bigint minvalue 1 maxvalue 9999999999 no cycle`,
  `create table if not exists jeugdaanbiedertoewijzing (
    id text primary key,
    aanvraag text not null references jeugdbesluit (aanvraag),
    toewijzingsnummer integer not null,
    aanbieder text not null references aanbieder (id),
    categorie text not null,
    code text not null,
    toegewezen_op timestamptz not null,
    ingangsdatum date not null,
    einddatum date not null,
    omvang_volume integer not null,
    omvang_eenheid text not null,
    omvang_frequentie text not null,
    reden_niet_via_berichtenverkeer text,
    constraint jeugdaanbiedertoewijzing_een_per_besluit unique (aanvraag),
    constraint jeugdaanbiedertoewijzing_nummer_uniek unique (toewijzingsnummer),
    constraint jeugdaanbiedertoewijzing_nummer_geldig check (toewijzingsnummer between 1 and 999999999),
    constraint jeugdaanbiedertoewijzing_einde_na_ingang check (einddatum >= ingangsdatum),
    constraint jeugdaanbiedertoewijzing_volume_geldig check (omvang_volume between 1 and 99999999),
    constraint jeugdaanbiedertoewijzing_eenheid_geldig check (omvang_eenheid in (${EENHEDEN})),
    constraint jeugdaanbiedertoewijzing_frequentie_geldig check (omvang_frequentie in (${FREQUENTIES}))
  )`,
  `create table if not exists jeugduitgaandbericht (
    id text primary key,
    toewijzing text not null references jeugdaanbiedertoewijzing (id),
    identificatie text not null,
    dagtekening date not null,
    aanleiding text not null,
    inhoud text not null,
    gemaakt_op timestamptz not null,
    constraint jeugduitgaandbericht_identificatie_geldig check (identificatie ~ '^[0-9]{1,12}$'),
    constraint jeugduitgaandbericht_identificatie_uniek unique (identificatie),
    constraint jeugduitgaandbericht_aanleiding_geldig check (aanleiding in ('bekendmaking', 'opnieuw versturen')),
    constraint jeugduitgaandbericht_dagtekening_klopt
      check (dagtekening = (gemaakt_op at time zone 'Europe/Amsterdam')::date),
    constraint jeugduitgaandbericht_inhoud_begrensd check (octet_length(inhoud) between 1 and 1000000)
  )`,
  `create unique index if not exists jeugduitgaandbericht_een_bij_bekendmaking
    on jeugduitgaandbericht (toewijzing) where aanleiding = 'bekendmaking'`,
  `create index if not exists jeugduitgaandbericht_toewijzing on jeugduitgaandbericht (toewijzing, gemaakt_op)`,
  `create table if not exists jeugdverzendpoging (
    bericht text not null references jeugduitgaandbericht (id),
    volgnummer integer not null,
    tijdstip timestamptz not null,
    uitkomst text not null,
    primary key (bericht, volgnummer),
    constraint jeugdverzendpoging_volgnummer_geldig check (volgnummer >= 1),
    constraint jeugdverzendpoging_uitkomst_geldig check (uitkomst in ('aangenomen', 'transportfout'))
  )`,
  `create unique index if not exists jeugdverzendpoging_een_aangenomen
    on jeugdverzendpoging (bericht) where uitkomst = 'aangenomen'`,
  `create table if not exists jeugdretourbericht (
    bericht text primary key references jeugduitgaandbericht (id),
    uitkomst text not null,
    retourcodes text[] not null default '{}',
    identificatie_retour text not null,
    dagtekening_retour date not null,
    ontvangen_op timestamptz not null,
    constraint jeugdretourbericht_uitkomst_geldig check (uitkomst in ('goedgekeurd', 'afgekeurd')),
    constraint jeugdretourbericht_codes_bij_uitkomst check (uitkomst = 'afgekeurd' or cardinality(retourcodes) = 0),
    constraint jeugdretourbericht_identificatie_geldig check (char_length(identificatie_retour) between 1 and 12)
  )`,
  `create table if not exists jeugdtoewijzingstaak (
    id text primary key default gen_random_uuid()::text,
    toewijzing text not null references jeugdaanbiedertoewijzing (id),
    bericht text references jeugduitgaandbericht (id),
    reden text not null,
    tijdstip timestamptz not null,
    constraint jeugdtoewijzingstaak_reden_geldig check (
      (bericht is not null and reden in ('afgekeurd', 'uitgebleven', 'niet verzonden', 'gezagsdrager veranderd',
        'bron niet bereikbaar'))
      or (bericht is null and reden in ('contactgegeven beoordelen', 'niet via het berichtenverkeer', 'bericht niet geldig')))
  )`,
  `create index if not exists jeugdtoewijzingstaak_toewijzing on jeugdtoewijzingstaak (toewijzing, tijdstip)`,
  `create unique index if not exists jeugdtoewijzingstaak_een_per_antwoord
    on jeugdtoewijzingstaak (bericht, reden) where reden in ('afgekeurd', 'uitgebleven')`,
  // Afsluiten hoort bij precies één taak: komt er daarna een nieuwe, dan staat die open.
  `alter table jeugdtaakafsluiting add column if not exists toewijzingstaak text references jeugdtoewijzingstaak (id)`,
  `alter table jeugdtaakafsluiting drop constraint if exists jeugdtaakafsluiting_toewijzingstaak_klopt`,
  `alter table jeugdtaakafsluiting add constraint jeugdtaakafsluiting_toewijzingstaak_klopt
    check ((taak = 'toewijzing') = (toewijzingstaak is not null))`,
  `create unique index if not exists jeugdtaakafsluiting_een_per_toewijzingstaak
    on jeugdtaakafsluiting (toewijzingstaak) where toewijzingstaak is not null`,
  `create table if not exists jeugdketen_aanwijzing (
    aanvraag text primary key references jeugdaanvraag (id),
    gedrag text not null,
    constraint jeugdketen_aanwijzing_gedrag_geldig
      check (gedrag in ('goedkeuren', 'afkeuren', 'geen antwoord', 'transportfout'))
  )`,
  `create or replace view jeugdbericht_te_verzenden with (security_barrier = true) as
    select b.id, b.toewijzing, b.gemaakt_op, t.aanvraag, t.toegewezen_op,
      ouder.id as ouder, ouder.bsn as bsn_ouder, kind.id as jeugdige, kind.bsn as bsn_jeugdige, kind.geboortedatum,
      coalesce((select k.soort = 'geblokkeerd' from jeugdblokkade k
        where k.ouder = ouder.id and k.jeugdige = kind.id order by k.nummer desc limit 1), false) as geblokkeerd,
      -- Wanneer het gezag voor een verzending het laatst is getoetst: een bericht dat niet weg mag, komt niet elke ronde.
      (select max(v.tijdstip) from jeugdbevoegdheid v
        where v.aanvraag = t.aanvraag and v.handeling = 'verzenden') as getoetst_op,
      (select v.uitkomst from jeugdbevoegdheid v
        where v.aanvraag = t.aanvraag and v.handeling = 'verzenden' order by v.tijdstip desc, v.id desc limit 1)
        as getoetste_uitkomst
    from jeugduitgaandbericht b
    join jeugdaanbiedertoewijzing t on t.id = b.toewijzing
    join jeugdbetrokkenheid o on o.aanvraag = t.aanvraag and o.rol = 'aanvrager'
    join persoon ouder on ouder.id = o.persoon
    join jeugdbetrokkenheid j on j.aanvraag = t.aanvraag and j.rol = 'jeugdige'
    join persoon kind on kind.id = j.persoon
    where not exists (select 1 from jeugdverzendpoging p where p.bericht = b.id and p.uitkomst = 'aangenomen')`,
  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
     app text := 'app_' || gemeente;
     verzender text := 'ketenverzender_' || gemeente;
   begin
     execute format('grant select, insert on jeugdaanbiedertoewijzing, jeugdtoewijzingstaak to %I', app);
     execute format('grant insert on jeugduitgaandbericht to %I', app);
     execute format('grant select (id, toewijzing, identificatie, dagtekening, aanleiding, gemaakt_op)
       on jeugduitgaandbericht to %I', app);
     execute format('grant select on jeugdverzendpoging, jeugdretourbericht to %I', app);
     execute format('grant usage on sequence jeugdtoewijzingsnummer_reeks, jeugdberichtidentificatie_reeks to %I', app);

     execute format('grant select on jeugdbericht_te_verzenden, jeugduitgaandbericht, jeugdketen_aanwijzing,
       nagebootste_gezagsbron_aanwijzing to %I', verzender);
     -- Alleen om de aanwijzing van de nagebootste keten bij het bericht te vinden.
     execute format('grant select (id, aanvraag) on jeugdaanbiedertoewijzing to %I', verzender);
     execute format('grant select, insert on jeugdverzendpoging, jeugdretourbericht, jeugdtoewijzingstaak to %I', verzender);
     execute format('grant insert on jeugdbevoegdheid to %I', verzender);
   end
   $$`,
] as const;

// Een toewijzing is bewijs van wat de aanbieder kreeg: terug kan alleen zolang er geen is.
const TERUG = [
  `do $$
   declare
     verzender text := 'ketenverzender_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     if to_regclass('public.jeugdaanbiedertoewijzing') is not null then
       if exists (select 1 from jeugdaanbiedertoewijzing) then
         raise exception 'er zijn toewijzingen van jeugdhulp aan een aanbieder; de tabellen gaan niet weg';
       end if;
     end if;
     execute format('revoke insert on jeugdbevoegdheid from %I', verzender);
     execute format('revoke select on nagebootste_gezagsbron_aanwijzing from %I', verzender);
   end
   $$`,
  `drop view if exists jeugdbericht_te_verzenden`,
  `drop table if exists jeugdketen_aanwijzing`,
  `alter table jeugdtaakafsluiting drop column if exists toewijzingstaak`,
  `drop table if exists jeugdtoewijzingstaak`,
  `drop table if exists jeugdretourbericht`,
  `drop table if exists jeugdverzendpoging`,
  `drop table if exists jeugduitgaandbericht`,
  `drop table if exists jeugdaanbiedertoewijzing`,
  `drop sequence if exists jeugdberichtidentificatie_reeks`,
  `drop sequence if exists jeugdtoewijzingsnummer_reeks`,
  `alter table jeugdtaakafsluiting drop constraint if exists jeugdtaakafsluiting_taak_geldig`,
  `alter table jeugdtaakafsluiting add constraint jeugdtaakafsluiting_taak_geldig
    check (taak in ('bevoegdheid veranderd', 'bekendmaking aan de andere ouder'))`,
  `alter table jeugdbesluitconcept drop column if exists telefoon_ouder`,
  `alter table jeugdbesluitconcept drop column if exists reden_niet_via_berichtenverkeer`,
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
