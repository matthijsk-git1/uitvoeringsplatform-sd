import { type Kysely, sql } from 'kysely';

// Rekenen bij Inkomen (R-065, R-066 en R-067 in docs/context/inkomen/regels.md; ADR-0048, optie 4A).
//
// - `inkomensberekening`: de versie van de regels, wat de consulent opgaf, de stappen en de uitkomst. Alleen toevoegen: opnieuw vastleggen is een nieuwe rij.
// - `inkomensberekening_feit` en `inkomensberekening_parameter`: de gebruikte feiten en parameterrijen. De bedragen daarvan staan er niet nog een keer: een
//   feit en een parameter veranderen nooit.
// - `inkomensberekening_andere_kosten`: andere bijzondere kosten die al uit de draagkracht zijn betaald, met waar dat uit blijkt.
// - De draagkrachtperiode, de vaststelling en het verbruik komen met het besluit (stap I6): zonder besluit verbruikt er niets.
// - Alleen `inkomen_<gemeente>` leest en voegt toe; niemand wijzigt of verwijdert.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const TABELLEN =
  'inkomensberekening_andere_kosten, inkomensberekening_parameter, inkomensberekening_feit, inkomensberekening';

const STAPPEN_UP = [
  `create table if not exists inkomensberekening (
    aanvraag text not null references inkomensaanvraag (id),
    volgnummer integer not null,
    regels text not null,
    eerdere_kosten integer,
    eerdere_kosten_herkomst text,
    uit_vermogen integer not null,
    vrijgesteld_inkomen_tienduizendsten bigint not null,
    inkomen_daarboven_tienduizendsten bigint not null,
    uit_inkomen_voor_afronden text not null,
    uit_inkomen integer not null,
    draagkracht integer not null,
    draagkracht_nog_over integer not null,
    zelf_te_dragen integer not null,
    bijstand integer not null,
    drempel text not null,
    drempelbedrag integer,
    actor text not null,
    tijdstip timestamptz not null,
    constraint inkomensberekening_pkey primary key (aanvraag, volgnummer),
    constraint inkomensberekening_volgnummer_geldig check (volgnummer >= 1),
    constraint inkomensberekening_eerdere_kosten_geldig check (
      (eerdere_kosten is null) = (eerdere_kosten_herkomst is null) and eerdere_kosten >= 0
      and btrim(eerdere_kosten_herkomst) <> '' and length(eerdere_kosten_herkomst) <= 500),
    constraint inkomensberekening_niet_negatief check (least(uit_vermogen, vrijgesteld_inkomen_tienduizendsten,
      inkomen_daarboven_tienduizendsten, uit_inkomen, draagkracht, draagkracht_nog_over, zelf_te_dragen, bijstand, drempelbedrag) >= 0),
    constraint inkomensberekening_uit_inkomen_geldig check (uit_inkomen_voor_afronden ~ '^[0-9]+([.][0-9]+)?$'),
    -- 'eerdere kosten nodig' is geen uitkomst: dan is er nog iets te vragen (R-066).
    constraint inkomensberekening_drempel_geldig check (drempel in ('niet toegepast', 'erboven', 'weigeren kan')
      and (drempel = 'niet toegepast') = (drempelbedrag is null))
  )`,
  `create table if not exists inkomensberekening_feit (
    aanvraag text not null,
    berekening integer not null,
    feit integer not null,
    constraint inkomensberekening_feit_pkey primary key (aanvraag, berekening, feit),
    constraint inkomensberekening_feit_bij_berekening
      foreign key (aanvraag, berekening) references inkomensberekening (aanvraag, volgnummer),
    constraint inkomensberekening_feit_bij_feit foreign key (aanvraag, feit) references inkomensfeit (aanvraag, volgnummer)
  )`,
  `create table if not exists inkomensberekening_parameter (
    aanvraag text not null,
    berekening integer not null,
    parameter bigint not null references parameter (id),
    constraint inkomensberekening_parameter_pkey primary key (aanvraag, berekening, parameter),
    constraint inkomensberekening_parameter_bij_berekening
      foreign key (aanvraag, berekening) references inkomensberekening (aanvraag, volgnummer)
  )`,
  // Na een correctie: welke berekeningen rusten op die ene rij (ADR-0048).
  `create index if not exists inkomensberekening_parameter_rij on inkomensberekening_parameter (parameter)`,
  `create table if not exists inkomensberekening_andere_kosten (
    aanvraag text not null,
    berekening integer not null,
    nummer integer not null,
    bedrag integer not null,
    herkomst text not null,
    constraint inkomensberekening_andere_kosten_pkey primary key (aanvraag, berekening, nummer),
    constraint inkomensberekening_andere_kosten_bij_berekening
      foreign key (aanvraag, berekening) references inkomensberekening (aanvraag, volgnummer),
    constraint inkomensberekening_andere_kosten_nummer_geldig check (nummer >= 1),
    constraint inkomensberekening_andere_kosten_bedrag_geldig check (bedrag >= 0),
    constraint inkomensberekening_andere_kosten_herkomst_geldig check (btrim(herkomst) <> '' and length(herkomst) <= 500)
  )`,
  `do $$
   begin
     execute format('grant select, insert on ${TABELLEN} to %I', 'inkomen_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
] as const;

const STAPPEN_DOWN = [
  `do $$
   begin
     if to_regclass('public.inkomensberekening') is not null then
       if exists (select 1 from inkomensberekening) then
         raise exception 'er zijn berekeningen van bijzondere bijstand; de tabellen gaan niet weg (ADR-0048)';
       end if;
     end if;
   end
   $$`,
  `drop table if exists ${TABELLEN}`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

// Terug kan alleen zolang er niets is berekend.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
}
