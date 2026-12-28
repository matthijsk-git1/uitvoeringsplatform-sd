import { type Kysely, sql } from 'kysely';

// De andere ouder met gezag en de blokkade (R-039 en R-040 in docs/context/jeugd/regels.md; ADR-0043).
//
// - `jeugdandereouder`: wat de jeugdconsulent over de andere ouder vastlegde. Het hoogste nummer geldt; een eerdere uitkomst
//   blijft staan. Geen naam en geen vrije tekst: wat de andere ouder precies zei, hoort hier niet.
// - `jeugdblokkade`: een medewerker maakt het antwoord van de bron strenger, voor deze ouder en dit kind. Opheffen is een
//   nieuwe rij; het hoogste nummer geldt.
// - Er is geen tabel met taken: een taak volgt uit deze rijen (ADR-0029).
// - De app-rol leest en voegt toe. De vernietiger leest alleen of er nog iets naar een persoon wijst (R-046).
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const OPDRACHTEN = [
  `create table if not exists jeugdandereouder (
    aanvraag text not null references jeugdaanvraag (id),
    nummer integer not null,
    uitkomst text not null,
    dag date not null,
    manier text not null,
    actor text not null,
    tijdstip timestamptz not null,
    primary key (aanvraag, nummer),
    constraint jeugdandereouder_nummer_geldig check (nummer >= 1),
    constraint jeugdandereouder_uitkomst_geldig check (uitkomst in ('geen bezwaar gebleken', 'bezwaar', 'niet bereikt')),
    constraint jeugdandereouder_manier_geldig check (manier in ('telefoon', 'gesprek', 'brief', 'e-mail'))
  )`,
  `create table if not exists jeugdblokkade (
    ouder text not null references persoon (id),
    jeugdige text not null references persoon (id),
    nummer integer not null,
    soort text not null,
    reden text,
    aanvraag text not null references jeugdaanvraag (id),
    actor text not null,
    tijdstip timestamptz not null,
    primary key (ouder, jeugdige, nummer),
    constraint jeugdblokkade_nummer_geldig check (nummer >= 1),
    constraint jeugdblokkade_twee_personen check (ouder <> jeugdige),
    constraint jeugdblokkade_soort_geldig check (soort in ('geblokkeerd', 'opgeheven')),
    constraint jeugdblokkade_reden_geldig check (
      case soort when 'geblokkeerd'
        then reden is not null and reden in ('uitspraak nog niet in de bron', 'onduidelijk wie het gezag heeft')
      else reden is null end)
  )`,
  `create index if not exists jeugdblokkade_jeugdige on jeugdblokkade (jeugdige)`,
  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
     vernietiger text := 'vernietiger_' || gemeente;
   begin
     if not exists (select from pg_roles where rolname = vernietiger) then
       raise exception 'rol % ontbreekt: het init-script van postgres maakt hem bij een leeg volume (pnpm infra:down)',
         vernietiger;
     end if;
     execute format('grant select, insert on jeugdandereouder, jeugdblokkade to %I', 'app_' || gemeente);
     execute format('grant select (ouder, jeugdige) on jeugdblokkade to %I', vernietiger);
   end
   $$`,
] as const;

// Terug kan alleen zolang er niets is vastgelegd; dat zou anders stil verdwijnen, en een blokkade daarmee opengaan.
const TERUG = [
  `do $$
   begin
     if to_regclass('public.jeugdblokkade') is not null and to_regclass('public.jeugdandereouder') is not null then
       if exists (select 1 from jeugdblokkade) or exists (select 1 from jeugdandereouder) then
         raise exception 'er is iets vastgelegd over een ouder; de tabellen gaan niet weg (ADR-0043)';
       end if;
     end if;
   end
   $$`,
  `drop table if exists jeugdblokkade`,
  `drop table if exists jeugdandereouder`,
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
