import { type Kysely, sql } from 'kysely';

// Een aanvraag jeugdhulp intrekken (R-049 in docs/context/jeugd/regels.md; ADR-0045, aanvulling Jeugd).
//
// - `jeugdintrekking`: de dag waarop de ouder het liet weten, de manier, en wie dat wanneer vastlegde; hoogstens één per aanvraag.
//   Geen reden. De app-rol leest en voegt toe; geen andere rol heeft hier rechten. Het dossier gaat dicht met een rij in
//   `jeugdsluiting` (0053), in dezelfde transactie.
// - `jeugdbericht`: een nieuwe soort `aanvraag ingetrokken`, de bevestiging voor wie instemde met het portaal. De mail erbij noemt geen
//   datum, dus alleen bij deze soort is `datum` leeg.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const OPDRACHTEN = [
  `create table if not exists jeugdintrekking (
    aanvraag text primary key references jeugdaanvraag (id),
    ingetrokken_op date not null,
    weg text not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint jeugdintrekking_weg_geldig check (weg in ('brief', 'e-mail', 'telefoon', 'balie')),
    constraint jeugdintrekking_niet_in_de_toekomst
      check (ingetrokken_op <= (tijdstip at time zone 'Europe/Amsterdam')::date)
  )`,
  `alter table jeugdbericht drop constraint if exists jeugdbericht_soort_geldig`,
  `alter table jeugdbericht add constraint jeugdbericht_soort_geldig
    check (soort in ('ontvangstbevestiging', 'besluit', 'aanvraag ingetrokken'))`,
  `alter table jeugdbericht alter column datum drop not null`,
  `alter table jeugdbericht drop constraint if exists jeugdbericht_datum_klopt`,
  `alter table jeugdbericht add constraint jeugdbericht_datum_klopt
    check ((soort = 'aanvraag ingetrokken') = (datum is null))`,
  `do $$
   begin
     execute format('grant select, insert on jeugdintrekking to %I',
       'app_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
] as const;

// Terug kan alleen zolang er niets is ingetrokken; dat zou anders stil verdwijnen, en `datum` kan dan niet verplicht worden. Een bericht
// `aanvraag ingetrokken` ontstaat alleen met een intrekking.
const TERUG = [
  `do $$
   begin
     if to_regclass('public.jeugdintrekking') is not null then
       if exists (select 1 from jeugdintrekking) then
         raise exception 'er is een aanvraag jeugdhulp ingetrokken; de tabel gaat niet weg';
       end if;
     end if;
   end
   $$`,
  `drop table if exists jeugdintrekking`,
  `alter table jeugdbericht drop constraint if exists jeugdbericht_datum_klopt`,
  `alter table jeugdbericht alter column datum set not null`,
  `alter table jeugdbericht drop constraint if exists jeugdbericht_soort_geldig`,
  `alter table jeugdbericht add constraint jeugdbericht_soort_geldig check (soort in ('ontvangstbevestiging', 'besluit'))`,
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
