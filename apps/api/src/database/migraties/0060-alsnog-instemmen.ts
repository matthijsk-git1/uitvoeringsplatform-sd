import { type Kysely, sql } from 'kysely';

// Later alsnog instemmen met berichten via het portaal, tot het besluit is vastgesteld (R-025 van wmo-aanvraag, R-037 van jeugd;
// ADR-0031 en ADR-0037, aanvullingen "later alsnog instemmen"; B-007 art. 2:8).
//
// - Wmo: `instemming_portaal.herkomst` kent nu ook `later in het portaal`. De app-rol voegt daar al toe (migratie 0011).
// - Jeugd: `jeugdinstemming`, hoogstens één per aanvraag. De instemming bij het aanvragen blijft in `jeugdaanvraag` staan: die rij
//   verandert nooit. De app-rol leest en voegt toe. De vernietiger leest alleen of er nog iets naar een persoon wijst (R-046).
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const OPDRACHTEN = [
  `alter table instemming_portaal drop constraint if exists instemming_portaal_herkomst_geldig`,
  `alter table instemming_portaal add constraint instemming_portaal_herkomst_geldig
    check (herkomst in ('melden in het portaal', 'aanvragen in het portaal', 'later in het portaal'))`,
  `create table if not exists jeugdinstemming (
    aanvraag text primary key references jeugdaanvraag (id),
    ouder text not null references persoon (id),
    tijdstip timestamptz not null
  )`,
  `create index if not exists jeugdinstemming_ouder on jeugdinstemming (ouder)`,
  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select, insert on jeugdinstemming to %I', 'app_' || gemeente);
     execute format('grant select (ouder) on jeugdinstemming to %I', 'vernietiger_' || gemeente);
   end
   $$`,
] as const;

// Terug naar de check van migratie 0040, alleen voor nieuwe rijen (`not valid`): een instemming blijft staan. Bij Jeugd kan terug
// alleen zolang niemand later instemde; dat zou anders stil verdwijnen.
const TERUG = [
  `do $$
   begin
     if to_regclass('public.jeugdinstemming') is not null then
       if exists (select 1 from jeugdinstemming) then
         raise exception 'een ouder stemde later in; de tabel gaat niet weg';
       end if;
     end if;
   end
   $$`,
  `drop table if exists jeugdinstemming`,
  `alter table instemming_portaal drop constraint if exists instemming_portaal_herkomst_geldig`,
  `alter table instemming_portaal add constraint instemming_portaal_herkomst_geldig
    check (herkomst in ('melden in het portaal', 'aanvragen in het portaal')) not valid`,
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
