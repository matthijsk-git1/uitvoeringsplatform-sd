import { type Kysely, sql } from 'kysely';

// De teamleider legt vast van wanneer tot en met wanneer een consulent afwezig is (R-009 in docs/context/wmo-melding/regels.md; ADR-0027,
// aanvulling 2026-12-25; AUD-069; akkoord van Matthijs op 2026-12-24). De tabel is er sinds migratie 0008; toen las de app-rol haar alleen.
//
// - De einddatum mag leeg zijn: die is bij ziekte vaak nog niet bekend. De check van migratie 0008 geldt alleen als er een is.
// - De app-rol voegt een periode toe, zet de einddatum en verwijdert een periode. Van wie ze is en wanneer ze begint, wijzigt niemand:
//   dat is een nieuwe periode.
// - Er komt bewust geen kolom voor de reden (B-020 art. 5 lid 1 onder c).
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const rechten = (opdracht: 'grant' | 'revoke', voorzetsel: 'to' | 'from') => `do $$
   begin
     execute format('${opdracht} insert (medewerker, van, tot_en_met), update (tot_en_met), delete on afwezigheid ${voorzetsel} %I',
       'app_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`;

const OP = [`alter table afwezigheid alter column tot_en_met drop not null`, rechten('grant', 'to')] as const;

// Terug kan alleen zolang er geen periode zonder einddatum staat: een verzonnen einddatum zou iemand weer werk geven.
const TERUG = [
  rechten('revoke', 'from'),
  `do $$
   begin
     if exists (select 1 from afwezigheid where tot_en_met is null) then
       raise exception 'er is een afwezigheid zonder einddatum; die krijgt niet vanzelf een einde (ADR-0027)';
     end if;
   end
   $$`,
  `alter table afwezigheid alter column tot_en_met set not null`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of OP) await sql.raw(opdracht).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of TERUG) await sql.raw(opdracht).execute(db);
}
