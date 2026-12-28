import { type Kysely, sql } from 'kysely';

// De bedragen en percentages van Inkomen (R-065 en R-066 in docs/context/inkomen/regels.md; ADR-0048; akkoord van Matthijs op 2026-12-24).
//
// - Eén rij per naam en periode, met een begin, een einde en een bron. Er staat nog niets in: de landelijke bedragen komen uit
//   `infra/normen/inkomen.json` (commando `normen`), het beleid uit het inrichtingsbestand van de gemeente (commando `inrichten`).
// - Elke naam hoort bij precies één niveau en één eenheid. Een gemeente kan de norm dus niet overschrijven.
// - Alleen toevoegen, ook voor de beheerrol. Een correctie is een nieuwe rij met een latere registratie.
// - Elke rij geeft een regel in de geschiedenis van de inrichting en in de audit (ADR-0051), zoals elke andere inrichting. Er staat niets van een
//   inwoner in.
// - Alleen `inkomen_<gemeente>` leest de tabel (ADR-0050). De rollen van de Wmo en Jeugd hebben er geen recht op.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const SOORTEN = `
    ('norm alleenstaande', 'landelijk', 'centen'),
    ('vermogensgrens alleenstaande', 'landelijk', 'centen'),
    ('drempelbedrag', 'landelijk', 'centen'),
    ('vrijgesteld percentage', 'gemeente', 'honderdste procent'),
    ('draagkrachtpercentage', 'gemeente', 'honderdste procent'),
    ('draagkrachtperiode', 'gemeente', 'maanden'),
    ('drempelbedrag toepassen', 'gemeente', 'ja of nee'),
    ('eigen drempelbedrag', 'gemeente', 'centen')`;

const TABEL = `
  create table if not exists parameter (
    id bigint generated always as identity primary key,
    naam text not null,
    niveau text not null,
    eenheid text not null,
    waarde integer not null,
    geldt_van date not null,
    geldt_tot_en_met date not null,
    bron text not null,
    geregistreerd_op timestamptz(3) not null default clock_timestamp(),
    constraint parameter_soort_geldig check ((naam, niveau, eenheid) in (${SOORTEN})),
    constraint parameter_waarde_geldig check (case eenheid
      when 'centen' then waarde >= 0
      when 'honderdste procent' then waarde between 0 and case naam when 'draagkrachtpercentage' then 10000 else 100000 end
      when 'maanden' then waarde between 1 and 60
      else waarde in (0, 1) end),
    constraint parameter_periode_geldig check (geldt_van <= geldt_tot_en_met),
    constraint parameter_bron_gevuld check (btrim(bron) <> ''),
    -- Twee rijen met hetzelfde tijdstip voor dezelfde dag: dan is niet te zeggen welke telt.
    constraint parameter_een_registratie unique (naam, geldt_van, geregistreerd_op)
  )`;

const GROEIT_ALLEEN = `
  create or replace function parameter_groeit_alleen() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    raise exception '% op %: een bedrag verandert nooit, een correctie is een nieuwe rij (ADR-0048)', tg_op, tg_table_name;
  end
  $$`;

const TRIGGERS = [
  `create or replace trigger parameter_groeit_alleen before update or delete on parameter
     for each row execute function parameter_groeit_alleen()`,
  // De drie triggers van elke tabel met inrichting (ADR-0051, migratie 0065).
  `create or replace trigger inrichting_vastleggen after insert or delete on parameter
     for each row execute function inrichting_vastleggen('naam', 'geldt_van', 'id')`,
  `create or replace trigger inrichting_vastleggen_wijzigen after update on parameter
     for each row when (old.* is distinct from new.*) execute function inrichting_vastleggen('naam', 'geldt_van', 'id')`,
  `create or replace trigger inrichting_niet_legen before truncate on parameter
     for each statement execute function inrichting_niet_legen()`,
];

const INRICHTING = [
  'gemeente_instelling',
  'voorziening',
  'aanbieder',
  'voorziening_product',
  'jeugdproduct',
  'bewaarcategorie',
  'verdeelregel',
  'verdeelregel_wijk',
];
const lijst = (tabellen: readonly string[]) => tabellen.map((t) => `'${t}'`).join(', ');

/** De schrijffunctie van migratie 0065, met deze tabellen. */
const schrijven = (tabellen: readonly string[]) => `
  create or replace function inrichting_schrijven(
    _tabel text, _object text, _soort text, _actor text, _actortype text, _doel text, _oud jsonb, _nieuw jsonb) returns void
  language plpgsql
  security definer
  set search_path = pg_catalog, public
  as $$
  declare
    _klopt boolean;
  begin
    if pg_trigger_depth() < 1 then
      raise exception 'alleen de trigger op de inrichting schrijft de geschiedenis (ADR-0051)';
    end if;
    if _tabel not in (${lijst(tabellen)}) then
      raise exception 'geen geschiedenis voor %', _tabel;
    end if;
    -- De stand moet kloppen met wat de trigger meldt: de nieuwe rij staat er, of de verwijderde niet meer.
    execute format('select exists (select 1 from public.%I t where to_jsonb(t) = $1) = $2', _tabel)
      into _klopt using coalesce(_nieuw, _oud), _nieuw is not null;
    if not _klopt then
      raise exception 'de geschiedenis van % klopt niet met de stand (ADR-0051)', _tabel;
    end if;

    insert into public.inrichting_geschiedenis (tijdstip, soort, actor, actortype, tabel, object, oud, nieuw)
    values (now(), _soort, _actor, _actortype, _tabel, _object, _oud, _nieuw);
    -- Alleen de tabel en de sleutel in de audit; de waarden staan in de geschiedenis.
    insert into public.audit (gemeente, actor, actortype, handeling, objecttype, object_id, doel)
    values (coalesce(substring(current_database() from '^gemeente_(.+)$'), current_database()),
      _actor, _actortype, _soort, _tabel, _object, _doel);
  end
  $$`;

const geschiedenis = (tabellen: readonly string[], ookBestaandeRijen: boolean) => [
  `alter table inrichting_geschiedenis drop constraint if exists inrichting_geschiedenis_tabel_geldig`,
  `alter table inrichting_geschiedenis add constraint inrichting_geschiedenis_tabel_geldig check (tabel in (${lijst(tabellen)}))${ookBestaandeRijen ? '' : ' not valid'}`,
  schrijven(tabellen),
];

const RECHT = `do $$
   begin
     execute format('grant select on parameter to %I', 'inkomen_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`;

const OP = [TABEL, ...geschiedenis([...INRICHTING, 'parameter'], true), GROEIT_ALLEEN, ...TRIGGERS, RECHT];

const AF = [
  ...geschiedenis(INRICHTING, false),
  'drop table if exists parameter',
  'drop function if exists parameter_groeit_alleen()',
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of OP) await sql.raw(opdracht).execute(db);
}

// Terug gooit de bedragen weg. Wat er in de geschiedenis over staat, blijft: die groeit alleen (ADR-0051).
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of AF) await sql.raw(opdracht).execute(db);
}
