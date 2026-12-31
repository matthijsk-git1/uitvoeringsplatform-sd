import { type Kysely, sql } from 'kysely';

// Eerst laten reageren, en uitstel met instemming (R-089 in docs/context/wmo-aanvraag/regels.md; ADR-0055).
//
// - `reactieverzoek`: welke gegevens afwijken van wat de cliënt zelf gaf, tot en met welke dag hij kan reageren, en hoe de vraag hem bereikte. Meer
//   dan één per aanvraag kan; de laatste telt.
// - `reactie_op_verzoek`: wat de cliënt zei, wanneer en hoe; hoogstens één per vraag.
// - `beslisuitstel`: uitstel waarmee de cliënt schriftelijk instemde (B-007 art. 4:15 lid 2 onder a). De dagen tellen in de beslistermijn (R-026).
// - `bericht`: een nieuwe soort `reactie gevraagd`, met de laatste dag om te reageren voor de kennisgeving (art. 2:10 lid 2). Zoals 0031.
//
// De app-rol leest en voegt toe, en wijzigt niets. De vernietiger verwijdert ze met de zaak. De kennisgever leest alleen de nieuwe datum.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const NIEUWE_TABELLEN = ['reactieverzoek', 'reactie_op_verzoek', 'beslisuitstel'] as const;

const OPDRACHTEN = [
  `create table if not exists reactieverzoek (
    aanvraag text not null references aanvraag (id),
    volgnummer integer not null,
    afwijking text not null,
    gevraagd_op date not null,
    uiterlijk date not null,
    kanaal text not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint reactieverzoek_pk primary key (aanvraag, volgnummer),
    constraint reactieverzoek_volgnummer_geldig check (volgnummer >= 1),
    constraint reactieverzoek_afwijking_gevuld check (char_length(btrim(afwijking)) > 0),
    constraint reactieverzoek_kanaal_geldig check (kanaal in ('portaal', 'post')),
    constraint reactieverzoek_dag_van_vragen check (gevraagd_op = (tijdstip at time zone 'Europe/Amsterdam')::date),
    constraint reactieverzoek_tijd_om_te_reageren check (uiterlijk > gevraagd_op)
  )`,
  `create table if not exists reactie_op_verzoek (
    aanvraag text not null,
    volgnummer integer not null,
    gereageerd_op date not null,
    weg text not null,
    inhoud text not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint reactie_op_verzoek_pk primary key (aanvraag, volgnummer),
    constraint reactie_op_verzoek_fk foreign key (aanvraag, volgnummer) references reactieverzoek (aanvraag, volgnummer),
    constraint reactie_op_verzoek_weg_geldig check (weg in ('brief', 'e-mail', 'telefoon', 'balie')),
    constraint reactie_op_verzoek_inhoud_gevuld check (char_length(btrim(inhoud)) > 0),
    constraint reactie_op_verzoek_niet_in_de_toekomst
      check (gereageerd_op <= (tijdstip at time zone 'Europe/Amsterdam')::date)
  )`,
  `create table if not exists beslisuitstel (
    aanvraag text not null references aanvraag (id),
    volgnummer integer not null,
    ingestemd_op date not null,
    weg text not null,
    eerste_dag date not null,
    laatste_dag date not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint beslisuitstel_pk primary key (aanvraag, volgnummer),
    constraint beslisuitstel_volgnummer_geldig check (volgnummer >= 1),
    constraint beslisuitstel_weg_geldig check (weg in ('brief', 'e-mail')),
    constraint beslisuitstel_niet_in_de_toekomst check (ingestemd_op <= (tijdstip at time zone 'Europe/Amsterdam')::date),
    constraint beslisuitstel_na_instemming check (eerste_dag >= ingestemd_op),
    constraint beslisuitstel_einde_na_begin check (laatste_dag >= eerste_dag)
  )`,
  `alter table bericht add column if not exists reactie_tot date`,
  `alter table bericht drop constraint if exists bericht_soort_geldig`,
  `alter table bericht add constraint bericht_soort_geldig check (soort in ('ontvangstbevestiging', 'voorkeur opnieuw instellen',
    'verslag', 'ontvangstbevestiging aanvraag', 'beschikking', 'aanvraag ingetrokken', 'reactie gevraagd'))`,
  // Na down en weer up is de kolom leeg; de datum staat ook in de momentopname.
  `update bericht set reactie_tot = (inhoud ->> 'uiterlijk')::date where soort = 'reactie gevraagd' and reactie_tot is null`,
  `alter table bericht drop constraint if exists bericht_reactie_bij_soort`,
  `alter table bericht add constraint bericht_reactie_bij_soort check (
    (soort = 'reactie gevraagd' and reactie_tot is not null and melding is not null)
    or (soort <> 'reactie gevraagd' and reactie_tot is null))`,
  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select, insert on ${NIEUWE_TABELLEN.join(', ')} to %I', 'app_' || gemeente);
     execute format('grant delete on ${NIEUWE_TABELLEN.join(', ')} to %I', 'vernietiger_' || gemeente);
     ${NIEUWE_TABELLEN.map((t) => `execute format('grant select (aanvraag) on ${t} to %I', 'vernietiger_' || gemeente);`).join('\n     ')}
     execute format('grant select (reactie_tot) on bericht to %I', 'kennisgever_' || gemeente);
   end
   $$`,
] as const;

// Terug kan alleen zolang er niets is gevraagd en er geen uitstel is: dat zou anders stil verdwijnen, en de beslistermijn zou weer korter zijn. Een
// bericht blijft staan: de check geldt daarna alleen voor nieuwe rijen (`not valid`), zoals in 0061.
const TERUG = [
  `do $$
   declare
     tabel text;
     gevuld boolean;
   begin
     foreach tabel in array array['reactieverzoek', 'beslisuitstel'] loop
       if to_regclass('public.' || tabel) is not null then
         execute format('select exists (select 1 from %I)', tabel) into gevuld;
         if gevuld then
           raise exception 'er is een reactie gevraagd of uitstel vastgelegd; de tabellen gaan niet weg';
         end if;
       end if;
     end loop;
   end
   $$`,
  `drop table if exists reactie_op_verzoek`,
  `drop table if exists reactieverzoek`,
  `drop table if exists beslisuitstel`,
  `alter table bericht drop constraint if exists bericht_reactie_bij_soort`,
  `alter table bericht drop column if exists reactie_tot`,
  `alter table bericht drop constraint if exists bericht_soort_geldig`,
  `alter table bericht add constraint bericht_soort_geldig check (soort in ('ontvangstbevestiging', 'voorkeur opnieuw instellen',
    'verslag', 'ontvangstbevestiging aanvraag', 'beschikking', 'aanvraag ingetrokken')) not valid`,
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
