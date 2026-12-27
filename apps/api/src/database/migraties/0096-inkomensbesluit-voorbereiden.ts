import { type Kysely, sql } from 'kysely';

// Een besluit over bijzondere bijstand voorbereiden en aanbieden (R-068 in docs/context/inkomen/regels.md; ADR-0047, optie 1A).
//
// - `gemeente_instelling`: de functie en het mandaatbesluit waaronder de gemeente over bijstand besluit, zoals bij Jeugd (migratie 0068). Leeg tot de
//   gemeente ze instelt, met het inrichtingsbestand; tot dan biedt niemand een besluit aan.
// - `inkomensbesluitconcept`: elke opgeslagen versie, met waar ze op rust: de beoordeling, de berekening als er is gerekend, en het laatste feit van toen.
// - `inkomensaanbieding`: de consulent biedt één versie ter vaststelling aan, met wie er toen ondertekende.
// - Het volgnummer is dat van het besluit in de reeks bij de aanvraag. Het besluit zelf komt met de volgende stap.
// - Alleen `inkomen_<gemeente>` leest en voegt toe; niemand wijzigt of verwijdert. Van een aanbieding die vervalt, staat niets: dat volgt uit de gegevens.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const STAPPEN_UP = [
  ...['inkomen_functie', 'inkomen_mandaatbesluit'].flatMap((kolom) => [
    `alter table gemeente_instelling add column if not exists ${kolom} text`,
    `alter table gemeente_instelling drop constraint if exists gemeente_instelling_${kolom}_gevuld`,
    `alter table gemeente_instelling add constraint gemeente_instelling_${kolom}_gevuld
       check (${kolom} is null or char_length(btrim(${kolom})) > 0)`,
  ]),
  `create table if not exists inkomensbesluitconcept (
    aanvraag text not null references inkomensaanvraag (id),
    volgnummer integer not null,
    versie integer not null,
    soort text not null,
    bedrag integer,
    grond text,
    beoordeling integer not null,
    berekening integer,
    feit integer not null,
    weigert_om_drempel boolean,
    afwijking_reden text,
    motivering text not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint inkomensbesluitconcept_pkey primary key (aanvraag, volgnummer, versie),
    constraint inkomensbesluitconcept_nummers_geldig check (volgnummer >= 1 and versie >= 1),
    constraint inkomensbesluitconcept_bij_beoordeling
      foreign key (aanvraag, beoordeling) references inkomensbeoordeling (aanvraag, versie),
    constraint inkomensbesluitconcept_bij_berekening
      foreign key (aanvraag, berekening) references inkomensberekening (aanvraag, volgnummer),
    constraint inkomensbesluitconcept_bij_feit foreign key (aanvraag, feit) references inkomensfeit (aanvraag, volgnummer),
    constraint inkomensbesluitconcept_soort_geldig check (case soort
      when 'toekenning' then bedrag > 0 and bedrag is not null and grond is null and berekening is not null
      when 'afwijzing' then bedrag is null and afwijking_reden is null and grond is not null
        and grond in ('kosten', 'noodzaak', 'omstandigheden', 'te laat', 'draagkracht', 'drempelbedrag')
        and (berekening is not null) = (grond in ('draagkracht', 'drempelbedrag'))
      else false end),
    constraint inkomensbesluitconcept_tekst_geldig check (length(motivering) <= 10000
      and (afwijking_reden is null or (btrim(afwijking_reden) <> '' and length(afwijking_reden) <= 2000)))
  )`,
  `create table if not exists inkomensaanbieding (
    aanvraag text not null,
    volgnummer integer not null,
    versie integer not null,
    functie text not null,
    mandaatbesluit text not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint inkomensaanbieding_pkey primary key (aanvraag, volgnummer, versie),
    constraint inkomensaanbieding_bij_concept
      foreign key (aanvraag, volgnummer, versie) references inkomensbesluitconcept (aanvraag, volgnummer, versie)
  )`,
  `do $$
   declare
     inkomen text := 'inkomen_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select, insert on inkomensbesluitconcept, inkomensaanbieding to %I', inkomen);
     execute format('grant select (inkomen_functie, inkomen_mandaatbesluit) on gemeente_instelling to %I', inkomen);
   end
   $$`,
] as const;

const STAPPEN_DOWN = [
  `do $$
   begin
     if to_regclass('public.inkomensbesluitconcept') is not null then
       if exists (select 1 from inkomensbesluitconcept) then
         raise exception 'er is een besluit over bijzondere bijstand voorbereid; de tabellen gaan niet weg (ADR-0047)';
       end if;
     end if;
   end
   $$`,
  `drop table if exists inkomensaanbieding, inkomensbesluitconcept`,
  `alter table gemeente_instelling drop column if exists inkomen_functie, drop column if exists inkomen_mandaatbesluit`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

// Terug kan alleen zolang er geen besluit is voorbereid.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
}
