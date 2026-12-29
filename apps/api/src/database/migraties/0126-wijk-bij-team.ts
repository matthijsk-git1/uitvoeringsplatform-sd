import { type Kysely, sql } from 'kysely';

// Een wijk hoort bij een team (R-082 in docs/context/wmo-melding/regels.md; ADR-0027, aanvulling 2026-12-29; akkoord van Matthijs op 2026-12-29).
//
// - `wijkteam`: één rij per vastlegging; er verandert of verdwijnt nooit iets, ook niet door de beheerrol. Per wijk en ingangsdag telt de rij met het
//   hoogste nummer. Een rij zonder team: vanaf die dag heeft de wijk geen team. Een rij `ingetrokken` haalt weg wat er op die dag zou ingaan. De regel staat
//   in `wmo-melding/domain/wijkteam.ts`. Een ingangsdag ligt nooit vóór de dag van vastleggen, in Nederlandse tijd.
// - Geen verwijzing naar `wijk`: het inrichtingsbestand komt vóór de tabel van het CBS (migratie 0125). Het beheer toetst dat de wijk bestaat.
// - Alleen een team van de Wmo. `teambeheer_<gemeente>` kiest bovendien alleen een team met een teamleider: anders ziet niemand de meldingen.
// - Elke rij geeft een regel in de geschiedenis van de inrichting en in de audit (ADR-0051).
// - `melding.wijkteam`: de vastlegging die het team koos, zodat later is uit te leggen waarom een melding daar kwam. Ze verandert niet meer, net als de wijk.
//
// De verdeelregel op wijk, met één consulent per wijk, vervalt. Oude versies blijven staan, want toewijzingen verwijzen ernaar (AUD-097). Een team dat nu op
// wijk verdeelt, krijgt een versie `geen`: de teamleider wijst dan toe, tot de beheerder een andere keuze maakt. Niemand legt nog een nieuwe versie op wijk vast.
//
// Terug weigert zolang er een wijk bij een team hoort of een melding zo haar team kreeg. De versies `geen` blijven dan staan.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const VANDAAG = `(now() at time zone 'Europe/Amsterdam')::date`;
const VASTGELEGD = `(vastgelegd_op at time zone 'Europe/Amsterdam')::date`;

const TABEL = `
  create table if not exists wijkteam (
    id bigint generated always as identity primary key,
    wijkcode text not null,
    geldt_van date not null default ${VANDAAG},
    team text references team (id),
    ingetrokken boolean not null default false,
    vastgelegd_op timestamptz not null default now(),
    constraint wijkteam_wijkcode_geldig check (wijkcode ~ '^[0-9]{4}[0-9A-Z]{2}$'),
    constraint wijkteam_niet_met_terugwerkende_kracht check (geldt_van >= ${VASTGELEGD}),
    constraint wijkteam_intrekken_vooraf check (not ingetrokken or (team is null and geldt_van > ${VASTGELEGD}))
  )`;

// Na een herhaald Terug en Op telt het nummer door: de geschiedenis groeit alleen, en noemt elke rij bij haar nummer.
const NUMMER_NA_DE_GESCHIEDENIS = `
  select setval(pg_get_serial_sequence('wijkteam', 'id'), greatest(
    (select coalesce(max(id), 0) from wijkteam),
    (select coalesce(max(split_part(object, '/', 2)::bigint), 0) from inrichting_geschiedenis where tabel = 'wijkteam')) + 1, false)`;

const TRIGGERS = [
  `create or replace function wijkteam_groeit_alleen() returns trigger
   language plpgsql
   set search_path = pg_catalog, public
   as $$
   begin
     raise exception '% op %: het team van een wijk verandert nooit, een wijziging is een nieuwe rij (R-082)', tg_op, tg_table_name;
   end
   $$`,
  `create or replace trigger wijkteam_groeit_alleen before update or delete on wijkteam
     for each row execute function wijkteam_groeit_alleen()`,
  `create or replace function wijkteam_kan() returns trigger
   language plpgsql
   set search_path = pg_catalog, public
   as $$
   begin
     if not exists (select 1 from team t where t.id = new.team and t.domein = 'wmo') then
       raise exception 'team % is geen team van de Wmo (R-082)', new.team;
     end if;
     if current_user = 'teambeheer_' || substring(current_database() from '^gemeente_(.+)$')
       and not exists (select 1 from teamlid l where l.team = new.team and l.rol = 'teamleider') then
       raise exception 'team % heeft geen teamleider (R-082)', new.team;
     end if;
     return new;
   end
   $$`,
  `create or replace trigger wijkteam_kan before insert on wijkteam
     for each row when (new.team is not null) execute function wijkteam_kan()`,
  // De drie triggers van elke tabel met inrichting (ADR-0051, migratie 0065).
  `create or replace trigger inrichting_vastleggen after insert or delete on wijkteam
     for each row execute function inrichting_vastleggen('wijkcode', 'id')`,
  `create or replace trigger inrichting_vastleggen_wijzigen after update on wijkteam
     for each row when (old.* is distinct from new.*) execute function inrichting_vastleggen('wijkcode', 'id')`,
  `create or replace trigger inrichting_niet_legen before truncate on wijkteam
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
  'parameter',
  'ondertekening',
  'signaalgrens',
  'controle',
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

const WIJZIGING = `create or replace view wijkteam_wijziging with (security_barrier = true) as
  select w.id, w.wijkcode, w.geldt_van, w.team, w.ingetrokken, g.tijdstip, g.actor, g.actortype
  from wijkteam w
  join inrichting_geschiedenis g on g.tabel = 'wijkteam' and g.object = w.wijkcode || '/' || w.id`;

const MELDING = [
  `alter table melding add column if not exists wijkteam bigint references wijkteam (id)`,
  `alter table melding drop constraint if exists melding_wijkteam_bij_wijk`,
  `alter table melding add constraint melding_wijkteam_bij_wijk check (wijkteam is null or wijkcode is not null)`,
  // De functie van migratie 0125; de wijk zelf bewaakt de trigger daar.
  `create or replace trigger melding_wijkteam_ligt_vast before update of wijkteam on melding
     for each row when (coalesce(old.wijkuitkomst, old.wijkcode) is not null and old.wijkteam is distinct from new.wijkteam)
     execute function melding_wijk_ligt_vast()`,
];

const RECHTEN = `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select on wijkteam to %I, %I', 'app_' || gemeente, 'teambeheer_' || gemeente);
     execute format('grant update (wijkteam) on melding to %I', 'app_' || gemeente);
     execute format('grant insert (wijkcode, geldt_van, team, ingetrokken) on wijkteam to %I', 'teambeheer_' || gemeente);
     execute format('grant select on wijkteam_wijziging, wijk, wijktabel to %I', 'teambeheer_' || gemeente);
   end
   $$`;

// Dezelfde regel als `geldendeVersie` in wmo-melding/domain/verdeelregel.ts: per ingangsdag telt de hoogste versie, en een ingetrokken dag telt niet mee.
const GEEN_REGEL_OP_WIJK = `do $$
   declare
     _regel record;
   begin
     for _regel in
       with per_dag as (select distinct on (team, geldt_van) id, team, geldt_van, soort, ingetrokken from verdeelregel
           order by team, geldt_van, versie desc),
         telt as (select * from per_dag where not ingetrokken),
         nu as (select distinct on (team) id, team, soort, false as gepland, null::date as geldt_van from telt
           where geldt_van is null or geldt_van <= ${VANDAAG} order by team, telt.geldt_van desc nulls last)
       select * from nu where soort = 'wijk'
       union all
       select id, team, soort, true, geldt_van from telt where soort = 'wijk' and geldt_van > ${VANDAAG}
     loop
       insert into verdeelregel (id, versie, team, soort, geldt_van, ingetrokken)
       select _regel.id, max(versie) + 1, _regel.team, 'geen',
         case when _regel.gepland then _regel.geldt_van when bool_or(geldt_van is not null) then ${VANDAAG} end, _regel.gepland
       from verdeelregel where team = _regel.team;
     end loop;
   end
   $$`;

const NIET_MEER_OP_WIJK = [
  `create or replace function verdeelregel_niet_op_wijk() returns trigger
   language plpgsql
   set search_path = pg_catalog, public
   as $$
   begin
     raise exception 'een verdeelregel op wijk bestaat niet meer: een wijk hoort bij een team (R-082)';
   end
   $$`,
  `create or replace trigger verdeelregel_niet_op_wijk before insert on verdeelregel
     for each row when (new.soort = 'wijk') execute function verdeelregel_niet_op_wijk()`,
];

const OP = [
  TABEL,
  ...geschiedenis([...INRICHTING, 'wijkteam'], true),
  NUMMER_NA_DE_GESCHIEDENIS,
  ...TRIGGERS,
  WIJZIGING,
  ...MELDING,
  RECHTEN,
  GEEN_REGEL_OP_WIJK,
  ...NIET_MEER_OP_WIJK,
];

const NIETS_KWIJT = `do $$
   begin
     if to_regclass('public.wijkteam') is null then
       return;
     end if;
     if exists (select 1 from melding where wijkteam is not null) or exists (
         with per_dag as (select distinct on (wijkcode, geldt_van) * from wijkteam order by wijkcode, geldt_van, id desc),
           telt as (select * from per_dag where not ingetrokken)
         select 1 from telt where geldt_van > ${VANDAAG}
         union all
         select 1 from (select distinct on (wijkcode) team from telt where geldt_van <= ${VANDAAG} order by wijkcode, geldt_van desc) nu
           where nu.team is not null) then
       raise exception 'er hoort een wijk bij een team, of een melding kreeg zo haar team; terug zou dat weggooien (R-082)';
     end if;
   end
   $$`;

const AF = [
  NIETS_KWIJT,
  `do $$
   begin
     if to_regclass('public.wijkteam') is not null then
       execute format('revoke select on wijk, wijktabel from %I', 'teambeheer_' || substring(current_database() from '^gemeente_(.+)$'));
     end if;
   end
   $$`,
  'drop trigger if exists verdeelregel_niet_op_wijk on verdeelregel',
  'drop function if exists verdeelregel_niet_op_wijk()',
  'drop trigger if exists melding_wijkteam_ligt_vast on melding',
  'alter table melding drop column if exists wijkteam',
  'drop view if exists wijkteam_wijziging',
  'drop table if exists wijkteam',
  'drop function if exists wijkteam_groeit_alleen()',
  'drop function if exists wijkteam_kan()',
  ...geschiedenis(INRICHTING, false),
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of OP) await sql.raw(opdracht).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of AF) await sql.raw(opdracht).execute(db);
}
