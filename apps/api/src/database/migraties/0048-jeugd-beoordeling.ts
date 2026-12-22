import { type Kysely, sql } from 'kysely';

// De beoordeling en de documenten bij een aanvraag jeugdhulp (R-042 in docs/context/jeugd/regels.md; ADR-0030, ADR-0042).
//
// - `jeugdbeoordeling`: elke keer opslaan een versie; het hoogste nummer geldt. Een leeg deel is een lege tekst.
// - `jeugddocument`: wat het is en waar de inhoud staat in de objectopslag, zoals `document` van de Wmo (0014).
// - `jeugddocumentvrijgave`: hoogstens één per document. Wat de ouder ziet, volgt hieruit (ADR-0029).
// - De app-rol leest en voegt toe; geen andere rol heeft hier rechten.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const DELEN = ['hulpvraag', 'problemen', 'nodige_hulp', 'eigen_mogelijkheden', 'andere_wet', 'betrokkenheid_kind'];

const OPDRACHTEN = [
  `create table if not exists jeugdbeoordeling (
    aanvraag text not null references jeugdaanvraag (id),
    versie integer not null,
    ${DELEN.map((d) => `${d} text not null,`).join('\n    ')}
    verantwoordelijke text not null,
    actor text not null,
    tijdstip timestamptz not null,
    primary key (aanvraag, versie),
    constraint jeugdbeoordeling_versie_geldig check (versie >= 1),
    constraint jeugdbeoordeling_tekst_kort check (${DELEN.map((d) => `char_length(${d}) <= 4000`).join(' and ')}),
    constraint jeugdbeoordeling_geen_nummer check (char_length(verantwoordelijke) <= 100 and verantwoordelijke !~ '[0-9]')
  )`,
  `create table if not exists jeugddocument (
    id text primary key,
    aanvraag text not null references jeugdaanvraag (id),
    soort text not null,
    mediatype text not null,
    grootte integer not null,
    sha256 text not null,
    objectsleutel text not null unique,
    objectversie text not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint jeugddocument_soort_geldig check (
      soort in ('informatie van school', 'verslag van een hulpverlener', 'stuk van de ouder', 'ander stuk')),
    constraint jeugddocument_mediatype_geldig check (mediatype in ('application/pdf', 'image/jpeg', 'image/png')),
    constraint jeugddocument_grootte_geldig check (grootte between 1 and 5242880),
    constraint jeugddocument_sha256_hex check (sha256 ~ '^[0-9a-f]{64}$')
  )`,
  `create index if not exists jeugddocument_aanvraag on jeugddocument (aanvraag)`,
  `create table if not exists jeugddocumentvrijgave (
    document text primary key references jeugddocument (id),
    actor text not null,
    tijdstip timestamptz not null
  )`,
  `do $$
   begin
     execute format('grant select, insert on jeugdbeoordeling, jeugddocument, jeugddocumentvrijgave to %I',
       'app_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
] as const;

// Terug kan alleen zolang er niets is vastgelegd; dat zou anders stil verdwijnen.
const TERUG = [
  `do $$
   begin
     if to_regclass('public.jeugdbeoordeling') is not null and to_regclass('public.jeugddocument') is not null then
       if exists (select 1 from jeugdbeoordeling) or exists (select 1 from jeugddocument) then
         raise exception 'er is een beoordeling of een document bij een aanvraag jeugdhulp; de tabellen gaan niet weg';
       end if;
     end if;
   end
   $$`,
  `drop table if exists jeugddocumentvrijgave`,
  `drop table if exists jeugddocument`,
  `drop table if exists jeugdbeoordeling`,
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
