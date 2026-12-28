import { type Kysely, sql } from 'kysely';

// Twee instellingen per gemeente die uit staan tot de gemeente ze uitdrukkelijk aanzet (akkoord van Matthijs op 2026-12-24):
//
// - `voorbereider_mag_vaststellen` (R-030 in docs/context/wmo-aanvraag/regels.md; ADR-0037, aanvulling 2026-12-24; AUD-032): mag wie het
//   verslag of het concept schreef, de beschikking vaststellen? Alleen voor de Wmo; Jeugd weigert het altijd (R-043 van jeugd).
// - `melden_namens_ander` (R-007 in docs/context/wmo-melding/regels.md; ADR-0024, aanvulling 2026-12-24; AUD-031): mag een inwoner in het
//   portaal een melding doen namens een ander? Een toets op gezag of machtiging is er niet.
//
// Vlietdorp krijgt `melden_namens_ander` aan, zodat de specificatie "Melden namens een ander" blijft gelden; Heuvelstad niet. Dat gebeurt
// alleen als de kolom er net bij komt: nog een keer up zet een keuze van de gemeente niet terug. De trigger van migratie 0065 legt het
// aanzetten vast in de geschiedenis van de inrichting. De app-rol heeft select op de hele tabel, en dus ook op deze kolommen.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const OP = [
  `alter table gemeente_instelling add column if not exists voorbereider_mag_vaststellen boolean not null default false`,
  `do $$
   begin
     if not exists (select 1 from information_schema.columns
         where table_schema = 'public' and table_name = 'gemeente_instelling' and column_name = 'melden_namens_ander') then
       alter table gemeente_instelling add column melden_namens_ander boolean not null default false;
       if current_database() = 'gemeente_vlietdorp' then
         update gemeente_instelling set melden_namens_ander = true;
       end if;
     end if;
   end
   $$`,
] as const;

const TERUG = `alter table gemeente_instelling
  drop column if exists voorbereider_mag_vaststellen, drop column if exists melden_namens_ander`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of OP) await sql.raw(opdracht).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  await sql.raw(TERUG).execute(db);
}
