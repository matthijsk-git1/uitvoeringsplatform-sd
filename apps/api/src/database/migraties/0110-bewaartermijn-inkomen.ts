import { type Kysely, sql } from 'kysely';

// De bewaartermijnen van Inkomen (R-071 in docs/context/inkomen/regels.md; ADR-0040, aanvulling 2026-12-27; V-I15).
//
// - De selectielijst (B-052) onderscheidt drie resultaten: verstrekt (8.1), geweigerd (8.2) en afgebroken in het sociaal domein (8.4.1). De laatste telt in weken.
//   Een rij heeft daarom een termijn in jaren of in weken, nooit allebei.
// - Voor de Wmo en Jeugd verandert er niets: alleen `verstrekt`, en in jaren. De database bewaakt dat.
// - Deze migratie vult geen termijnen: die staan in het inrichtingsbestand van de gemeente (ADR-0051). Zonder rij heeft een dossier `geen categorie`.
// - `inkomen_<gemeente>` leest de tabel; alleen de beheerrol schrijft. De geschiedenis (migratie 0065) houdt bij wat er eerder gold.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const STAPPEN_UP = [
  `alter table bewaarcategorie add column if not exists bewaartermijn_weken integer`,
  `alter table bewaarcategorie alter column bewaartermijn_jaren drop not null`,
  `alter table bewaarcategorie drop constraint if exists bewaarcategorie_termijn_geldig`,
  `alter table bewaarcategorie add constraint bewaarcategorie_termijn_geldig check (
    num_nonnulls(bewaartermijn_jaren, bewaartermijn_weken) = 1
    and coalesce(bewaartermijn_jaren between 1 and 200, true) and coalesce(bewaartermijn_weken between 1 and 520, true))`,
  `alter table bewaarcategorie drop constraint if exists bewaarcategorie_domein_geldig`,
  `alter table bewaarcategorie add constraint bewaarcategorie_domein_geldig check (domein in ('wmo', 'jeugd', 'inkomen'))`,
  `alter table bewaarcategorie drop constraint if exists bewaarcategorie_resultaat_geldig`,
  `alter table bewaarcategorie add constraint bewaarcategorie_resultaat_geldig check (
    case when domein = 'inkomen' then resultaat in ('verstrekt', 'afgewezen', 'afgebroken')
      else resultaat = 'verstrekt' and bewaartermijn_weken is null end)`,
  `do $$
   begin
     execute format('grant select on bewaarcategorie to %I', 'inkomen_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
] as const;

const STAPPEN_DOWN = [
  `do $$
   begin
     execute format('revoke select on bewaarcategorie from %I', 'inkomen_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
  `delete from bewaarcategorie where domein = 'inkomen'`,
  `alter table bewaarcategorie drop constraint if exists bewaarcategorie_resultaat_geldig`,
  `alter table bewaarcategorie add constraint bewaarcategorie_resultaat_geldig check (resultaat in ('verstrekt'))`,
  `alter table bewaarcategorie drop constraint if exists bewaarcategorie_domein_geldig`,
  `alter table bewaarcategorie add constraint bewaarcategorie_domein_geldig check (domein in ('wmo', 'jeugd'))`,
  `alter table bewaarcategorie drop constraint if exists bewaarcategorie_termijn_geldig`,
  `alter table bewaarcategorie add constraint bewaarcategorie_termijn_geldig check (bewaartermijn_jaren between 1 and 200)`,
  `alter table bewaarcategorie alter column bewaartermijn_jaren set not null`,
  `alter table bewaarcategorie drop column if exists bewaartermijn_weken`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
}
