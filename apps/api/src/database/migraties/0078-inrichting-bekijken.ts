import { type Kysely, sql } from 'kysely';

// De beheerder bekijkt hoe zijn gemeente is ingericht (R-050 in docs/context/wmo-melding/regels.md; ADR-0035 en ADR-0051, aanvulling
// 2026-12-25; AUD-014). Alleen rechten om te lezen en één view; geen gegevens en geen nieuwe tabel.
//
// - `teambeheer_<gemeente>` leest de tabellen met de inrichting. Van de instelling las en wijzigde zij al twee kolommen (migratie 0075); ze
//   leest nu de hele rij, en wijzigt nog steeds alleen die twee.
// - De datum van de laatste wijziging komt uit de geschiedenis (migratie 0065), via de view `inrichting_laatst_gewijzigd`. De view geeft per
//   tabel alleen wanneer: niet wie, en niet de waarden. Bij de instelling geeft ze dat per veld, want de toets, de ondertekening en het
//   melden staan in één rij. De geschiedenis zelf blijft dicht.
// - Een rij `beginstand` heeft geen tijdstip en telt niet mee.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const VIEW = `create or replace view inrichting_laatst_gewijzigd with (security_barrier = true) as
  select g.tabel, null::text as veld, max(g.tijdstip) as tijdstip
  from inrichting_geschiedenis g
  where g.soort <> 'beginstand' and g.tabel <> 'gemeente_instelling'
  group by g.tabel
  union all
  select g.tabel, v.veld, max(g.tijdstip)
  from inrichting_geschiedenis g cross join lateral jsonb_object_keys(coalesce(g.nieuw, g.oud)) v (veld)
  where g.soort <> 'beginstand' and g.tabel = 'gemeente_instelling' and g.oud->v.veld is distinct from g.nieuw->v.veld
  group by g.tabel, v.veld`;

const TABELLEN = [
  'gemeente_instelling',
  'voorziening',
  'aanbieder',
  'voorziening_product',
  'jeugdproduct',
  'bewaarcategorie',
  'verdeelregel',
  'verdeelregel_wijk',
  'inrichting_laatst_gewijzigd',
].join(', ');

const RECHT = `do $$
   declare
     teambeheer text := 'teambeheer_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     if not exists (select from pg_roles where rolname = teambeheer) then
       raise exception 'rol % ontbreekt: het init-script van postgres maakt hem bij een leeg volume (pnpm infra:down)',
         teambeheer;
     end if;
     execute format('grant select on ${TABELLEN} to %I', teambeheer);
   end
   $$`;

// Een recht op de tabel intrekken haalt ook de rechten per kolom weg; de twee van migratie 0075 komen daarom terug.
const TERUG = `do $$
   declare
     teambeheer text := 'teambeheer_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     if to_regclass('public.inrichting_laatst_gewijzigd') is not null then
       execute format('revoke select on ${TABELLEN} from %I', teambeheer);
       execute format('grant select (wmo_team, jeugdteam) on gemeente_instelling to %I', teambeheer);
     end if;
   end
   $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of [VIEW, RECHT]) await sql.raw(opdracht).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of [TERUG, 'drop view if exists inrichting_laatst_gewijzigd'])
    await sql.raw(opdracht).execute(db);
}
