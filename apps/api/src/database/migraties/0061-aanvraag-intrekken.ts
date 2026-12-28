import { type Kysely, sql } from 'kysely';

// Een aanvraag voor de Wmo intrekken (R-048 in docs/context/wmo-aanvraag/regels.md; ADR-0045).
//
// - `aanvraagintrekking`: de dag waarop de cliënt het liet weten, de manier, en wie dat wanneer vastlegde; hoogstens één per
//   aanvraag. Geen reden. De aanvraag zelf verandert nooit (R-025). De app-rol leest en voegt toe; de vernietiger verwijdert haar
//   met de zaak.
// - `bericht`: een nieuwe soort `aanvraag ingetrokken`, de bevestiging voor wie instemde met het portaal; hoogstens één per melding.
//   Zonder datum of termijn, dus zonder nieuwe kolom: de kennisgever weet genoeg aan de soort.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const OPDRACHTEN = [
  `create table if not exists aanvraagintrekking (
    aanvraag text primary key references aanvraag (id),
    ingetrokken_op date not null,
    weg text not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint aanvraagintrekking_weg_geldig check (weg in ('brief', 'e-mail', 'telefoon', 'balie')),
    constraint aanvraagintrekking_niet_in_de_toekomst
      check (ingetrokken_op <= (tijdstip at time zone 'Europe/Amsterdam')::date)
  )`,
  `alter table bericht drop constraint if exists bericht_soort_geldig`,
  `alter table bericht add constraint bericht_soort_geldig check (soort in ('ontvangstbevestiging', 'voorkeur opnieuw instellen',
    'verslag', 'ontvangstbevestiging aanvraag', 'beschikking', 'aanvraag ingetrokken'))`,
  `alter table bericht drop constraint if exists bericht_intrekking_bij_melding`,
  `alter table bericht add constraint bericht_intrekking_bij_melding
    check (soort <> 'aanvraag ingetrokken' or melding is not null)`,
  `create unique index if not exists bericht_intrekking_per_melding on bericht (melding) where soort = 'aanvraag ingetrokken'`,
  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select, insert on aanvraagintrekking to %I', 'app_' || gemeente);
     execute format('grant delete on aanvraagintrekking to %I', 'vernietiger_' || gemeente);
     execute format('grant select (aanvraag) on aanvraagintrekking to %I', 'vernietiger_' || gemeente);
   end
   $$`,
] as const;

// Terug kan alleen zolang er niets is ingetrokken; dat zou anders stil verdwijnen, en de aanvraag weer openstaan. Een bericht blijft
// staan: de check geldt daarna alleen voor nieuwe rijen (`not valid`), zoals in 0031.
const TERUG = [
  `do $$
   begin
     if to_regclass('public.aanvraagintrekking') is not null then
       if exists (select 1 from aanvraagintrekking) then
         raise exception 'er is een aanvraag ingetrokken; de tabel gaat niet weg';
       end if;
     end if;
   end
   $$`,
  `drop table if exists aanvraagintrekking`,
  `drop index if exists bericht_intrekking_per_melding`,
  `alter table bericht drop constraint if exists bericht_intrekking_bij_melding`,
  `alter table bericht drop constraint if exists bericht_soort_geldig`,
  `alter table bericht add constraint bericht_soort_geldig check (soort in ('ontvangstbevestiging', 'voorkeur opnieuw instellen',
    'verslag', 'ontvangstbevestiging aanvraag', 'beschikking')) not valid`,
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
