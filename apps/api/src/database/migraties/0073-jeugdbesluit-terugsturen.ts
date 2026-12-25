import { type Kysely, sql } from 'kysely';

// Een aangeboden jeugdbesluit terugsturen, met een reden (R-043 in docs/context/jeugd/regels.md; ADR-0042, aanvulling 2026-12-25; AUD-066).
//
// `jeugdterugsturing`: hoogstens één per aanbieding, dus per versie van het concept met die beoordeling. De stand volgt daaruit (ADR-0029).
// De reden is vrije tekst over een kind en staat alleen hier. De app-rol leest en voegt toe; geen andere rol heeft hier rechten.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).
const OPDRACHTEN = [
  `create table if not exists jeugdterugsturing (
    aanvraag text not null,
    concept integer not null,
    beoordeling integer not null,
    reden text not null,
    actor text not null,
    tijdstip timestamptz not null,
    primary key (aanvraag, concept, beoordeling),
    constraint jeugdterugsturing_aanbieding_bestaat
      foreign key (aanvraag, concept, beoordeling) references jeugdaanbieding (aanvraag, concept, beoordeling),
    constraint jeugdterugsturing_reden_geldig check (btrim(reden) <> '' and char_length(reden) <= 2000)
  )`,
  `do $$
   begin
     execute format('grant select, insert on jeugdterugsturing to %I',
       'app_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
] as const;

// Zonder deze tabel zou een teruggestuurd besluit weer op vaststellen wachten: dan gaat de migratie niet terug.
const TERUG = [
  `do $$
   begin
     if to_regclass('public.jeugdterugsturing') is not null then
       if exists (select 1 from jeugdterugsturing) then
         raise exception 'er is een jeugdbesluit teruggestuurd; de tabel gaat niet weg';
       end if;
     end if;
   end
   $$`,
  `drop table if exists jeugdterugsturing`,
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
