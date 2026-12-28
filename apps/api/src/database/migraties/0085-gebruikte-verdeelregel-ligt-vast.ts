import { type Kysely, sql } from 'kysely';

// Een versie van een verdeelregel die is gebruikt, ligt vast (R-009 en R-050; ADR-0027, aanvulling 2026-12-25; AUD-097; akkoord van Matthijs op
// 2026-12-25). Bij elke automatische toewijzing staan de regel en de versie; wijzigt iemand die versie, dan klopt de uitleg niet meer.
//
// - Gebruikt is: er staat een toewijzing met deze regel en deze versie. Wijzigen en verwijderen geven dan een fout, ook voor de beheerrol, en dat
//   geldt ook voor de wijken van die versie. Een versie die nog nooit is gebruikt, is wel te verbeteren.
// - Stoppen met een regel was: haar weghalen. Dat kan nu niet meer, dus er is een soort `geen`: het team heeft vanaf die versie geen verdeelregel.
// - De trigger wacht op dezelfde lock als het verdelen (`vergrendelTeam` in `verdeel-opslag.ts`). Zonder die lock kan een wijziging net vóór een
//   lopende toewijzing slagen, terwijl die toewijzing nog met de oude inhoud rekent.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const SOORT = (soorten: string) => [
  `alter table verdeelregel drop constraint if exists verdeelregel_soort_geldig`,
  `alter table verdeelregel add constraint verdeelregel_soort_geldig check (soort in (${soorten}))`,
];

const OP = [
  ...SOORT(`'wijk', 'caseload', 'geen'`),
  `create or replace function weiger_gebruikte_verdeelregel(_regel text, _versie integer) returns void
   language plpgsql
   set search_path = pg_catalog, public
   as $$
   declare
     _team text;
   begin
     select team into _team from public.verdeelregel where id = _regel and versie = _versie;
     perform pg_advisory_xact_lock(hashtextextended('verdelen:' || _team, 0));
     if exists (select 1 from public.toewijzing where verdeelregel = _regel and verdeelregel_versie = _versie) then
       raise exception 'versie % van verdeelregel % is gebruikt en ligt vast: maak een nieuwe versie (ADR-0027)', _versie, _regel;
     end if;
   end
   $$`,
  `create or replace function gebruikte_verdeelregel_blijft() returns trigger
   language plpgsql
   set search_path = pg_catalog, public
   as $$
   begin
     if tg_op = 'UPDATE' and new is not distinct from old then
       return new;
     end if;
     if tg_table_name = 'verdeelregel' then
       perform public.weiger_gebruikte_verdeelregel(old.id, old.versie);
     else
       if tg_op <> 'INSERT' then
         perform public.weiger_gebruikte_verdeelregel(old.regel, old.versie);
       end if;
       if tg_op <> 'DELETE' then
         perform public.weiger_gebruikte_verdeelregel(new.regel, new.versie);
       end if;
     end if;
     return case tg_op when 'DELETE' then old else new end;
   end
   $$`,
  `create or replace trigger verdeelregel_blijft before update or delete on verdeelregel
     for each row execute function gebruikte_verdeelregel_blijft()`,
  `create or replace trigger verdeelregel_wijk_blijft before insert or update or delete on verdeelregel_wijk
     for each row execute function gebruikte_verdeelregel_blijft()`,
];

// Terug kan alleen zolang geen team is gestopt: de oude code kent de soort `geen` niet, en de vorige regel zou weer gaan verdelen.
const TERUG = [
  `do $$
   begin
     if exists (select 1 from verdeelregel where soort = 'geen') then
       raise exception 'er is een team dat stopte met zijn verdeelregel; dat gaat niet ongemerkt weg (ADR-0027)';
     end if;
   end
   $$`,
  `drop trigger if exists verdeelregel_blijft on verdeelregel`,
  `drop trigger if exists verdeelregel_wijk_blijft on verdeelregel_wijk`,
  `drop function if exists gebruikte_verdeelregel_blijft()`,
  `drop function if exists weiger_gebruikte_verdeelregel(text, integer)`,
  ...SOORT(`'wijk', 'caseload'`),
];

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
