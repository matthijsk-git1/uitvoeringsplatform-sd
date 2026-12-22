import { type Kysely, sql } from 'kysely';

// Het dossier van Jeugd sluiten en bewaren (R-046 in docs/context/jeugd/regels.md; ADR-0040).
//
// - `jeugdsluiting`: de consulent sloot het dossier. Hoogstens één rij per aanvraag; opnieuw openen bestaat niet. De app-rol leest
//   en voegt toe; teambeheer ziet alleen welke aanvraag dicht is, om open werk te tellen (R-023, BH8).
// - `bewaarcategorie` hoort vanaf nu bij een domein, en elk domein heeft zijn eigen categorie voor "verstrekt". Wat er stond, is van
//   de Wmo. De twee testgemeenten krijgen 8.1.2 met twintig jaar (B-052); een andere gemeente krijgt geen rij, en dan heeft een
//   dossier van Jeugd geen categorie. Een rij die er al staat, blijft zoals hij is.
// - `jeugdtaakafsluiting`: ook een antwoord van de aanbieder dat na het sluiten kwam, sluit de consulent af.
// - `retouren_gezien`, bij het sluiten en bij dat afsluiten: hoeveel antwoorden van de aanbieder er toen waren. Zijn het er meer, dan is
//   er een nieuw. Een tijdstip vergelijken kan niet: de verzender werkt ernaast, en zijn ronde kan vóór het sluiten zijn begonnen.
// - `jeugdkennisgeving`: de app-rol ziet per bericht alleen de uitkomst, om te weten of er nog een mail openstaat.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const OPDRACHTEN = [
  `create table if not exists jeugdsluiting (
    aanvraag text primary key references jeugdaanvraag (id),
    actor text not null,
    tijdstip timestamptz not null,
    retouren_gezien integer not null,
    constraint jeugdsluiting_retouren_gezien_geldig check (retouren_gezien >= 0)
  )`,
  `alter table bewaarcategorie add column if not exists domein text not null default 'wmo'`,
  `alter table bewaarcategorie drop constraint if exists bewaarcategorie_domein_geldig`,
  `alter table bewaarcategorie add constraint bewaarcategorie_domein_geldig check (domein in ('wmo', 'jeugd'))`,
  `alter table bewaarcategorie drop constraint if exists bewaarcategorie_een_per_resultaat`,
  `alter table bewaarcategorie add constraint bewaarcategorie_een_per_resultaat unique (domein, resultaat)`,
  `do $$
   begin
     if substring(current_database() from '^gemeente_(.+)$') in ('vlietdorp', 'heuvelstad') then
       insert into bewaarcategorie (nummer, omschrijving, bewaartermijn_jaren, grondslag, resultaat, domein)
       values ('8.1.2', 'Individuele jeugdhulpvoorziening verstrekt', 20, 'Selectielijst gemeenten 2020, 8.1.2', 'verstrekt', 'jeugd')
       on conflict do nothing;
     end if;
   end
   $$`,
  `alter table jeugdtaakafsluiting drop constraint if exists jeugdtaakafsluiting_taak_geldig`,
  `alter table jeugdtaakafsluiting add constraint jeugdtaakafsluiting_taak_geldig check (taak in
    ('bevoegdheid veranderd', 'bekendmaking aan de andere ouder', 'toewijzing', 'retourbericht na sluiten'))`,
  `alter table jeugdtaakafsluiting add column if not exists retouren_gezien integer`,
  `alter table jeugdtaakafsluiting drop constraint if exists jeugdtaakafsluiting_retouren_gezien_klopt`,
  `alter table jeugdtaakafsluiting add constraint jeugdtaakafsluiting_retouren_gezien_klopt
    check ((taak = 'retourbericht na sluiten') = (retouren_gezien is not null))`,
  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select, insert on jeugdsluiting to %I', 'app_' || gemeente);
     execute format('grant select (bericht, uitkomst) on jeugdkennisgeving to %I', 'app_' || gemeente);
     execute format('grant select (aanvraag) on jeugdsluiting to %I', 'teambeheer_' || gemeente);
   end
   $$`,
] as const;

// Een sluiting zegt vanaf wanneer het dossier bewaard blijft: terug kan alleen zolang er geen is.
const TERUG = [
  `do $$
   declare
     app text := 'app_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     if to_regclass('public.jeugdsluiting') is not null then
       if exists (select 1 from jeugdsluiting) then
         raise exception 'er zijn gesloten dossiers van Jeugd; de tabel gaat niet weg';
       end if;
     end if;
     execute format('revoke select (bericht, uitkomst) on jeugdkennisgeving from %I', app);
     if exists (select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'bewaarcategorie' and column_name = 'domein') then
       delete from bewaarcategorie where domein <> 'wmo';
     end if;
   end
   $$`,
  `drop table if exists jeugdsluiting`,
  `alter table jeugdtaakafsluiting drop column if exists retouren_gezien`,
  `alter table bewaarcategorie drop constraint if exists bewaarcategorie_een_per_resultaat`,
  `alter table bewaarcategorie drop column if exists domein`,
  `alter table bewaarcategorie add constraint bewaarcategorie_een_per_resultaat unique (resultaat)`,
  `alter table jeugdtaakafsluiting drop constraint if exists jeugdtaakafsluiting_taak_geldig`,
  `alter table jeugdtaakafsluiting add constraint jeugdtaakafsluiting_taak_geldig
    check (taak in ('bevoegdheid veranderd', 'bekendmaking aan de andere ouder', 'toewijzing'))`,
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
