import { type Kysely, sql } from 'kysely';

// Gezag dat in onderzoek is (R-039 in docs/context/jeugd/regels.md; ADR-0043, aanvulling 2026-12-22; B-071). De bron noemt het
// gezag dan wel, met de aanduiding dat het ter discussie staat. Wij tellen dat als twijfel: dicht.
//
// - `jeugdbevoegdheid.in_onderzoek`: of de bron dat bij deze toets zei, zodat de consulent ziet waarom de ouder niet verder kan.
//   Een check houdt vast dat er dan nooit `bevoegd` staat, en dat een bron die zweeg niets over een onderzoek zei.
// - `nagebootste_gezagsbron_aanwijzing.in_onderzoek`: zo zegt de nagebootste bron het over een testkind.
//
// De rechten gelden per tabel en dus ook voor deze kolommen. Herhaalbaar en zonder eigen transactie (LES-0014).

const HEEN = [
  `alter table jeugdbevoegdheid add column if not exists in_onderzoek boolean not null default false`,
  `alter table jeugdbevoegdheid drop constraint if exists jeugdbevoegdheid_onderzoek_is_dicht`,
  `alter table jeugdbevoegdheid add constraint jeugdbevoegdheid_onderzoek_is_dicht
    check (not in_onderzoek or uitkomst in ('niet bevoegd', 'niet ondersteund'))`,
  `alter table nagebootste_gezagsbron_aanwijzing add column if not exists in_onderzoek boolean not null default false`,
] as const;

// Een vaststelling is bewijs: terug kan alleen zolang er geen met een onderzoek is.
const TERUG = [
  `do $$
   begin
     if exists (select from information_schema.columns where table_name = 'jeugdbevoegdheid' and column_name = 'in_onderzoek') then
       if exists (select 1 from jeugdbevoegdheid where in_onderzoek) then
         raise exception 'er zijn vaststellingen met gezag in onderzoek; de kolom gaat niet weg (ADR-0043)';
       end if;
     end if;
   end
   $$`,
  `alter table jeugdbevoegdheid drop column if exists in_onderzoek`,
  `alter table nagebootste_gezagsbron_aanwijzing drop column if exists in_onderzoek`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of HEEN) await sql.raw(opdracht).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of TERUG) await sql.raw(opdracht).execute(db);
}
