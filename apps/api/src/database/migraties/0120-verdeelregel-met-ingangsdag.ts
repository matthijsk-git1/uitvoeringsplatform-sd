import { type Kysely, sql } from 'kysely';

// De beheerder kiest hoe een team nieuwe meldingen verdeelt, met een ingangsdag (R-076 in docs/context/wmo-melding/regels.md; ADR-0052, aanvulling
// 2026-12-29; akkoord van Matthijs op 2026-12-28).
//
// - Een versie van `verdeelregel` (migraties 0008 en 0085) krijgt een ingangsdag. Per team en ingangsdag telt de hoogste versie; een versie
//   `ingetrokken` haalt weg wat er op die dag zou ingaan. Een versie zonder ingangsdag geldt vanaf het begin: dat is wat er al stond.
// - Een ingangsdag ligt nooit vóór de dag van vastleggen, in Nederlandse tijd. Intrekken kan alleen vooraf.
// - `teambeheer_<gemeente>` voegt versies toe, altijd met een ingangsdag en nooit op wijk. Wijzigen of verwijderen kan die rol niet; de rol van de
//   toepassing leest alleen, zoals het was.
// - Voor de beheerder, zonder zaken en zonder namen: de view `verdeelregel_wijziging` (wie, wanneer en wat; de geschiedenis zelf blijft dicht), de view
//   `onverdeelde_melding` (hoeveel nieuwe meldingen er per team zonder consulent liggen) en de functie `verdeelbezetting` (hoeveel consulenten er op een
//   dag meedoen). Die functie telt met de rechten van de eigenaar: `teambeheer_<gemeente>` mag `afwezigheid` niet lezen (BE-I1).
//
// Terug laat gelden wat er vandaag geldt; staat er iets gepland, dan weigert Down.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const VANDAAG = `(now() at time zone 'Europe/Amsterdam')::date`;
const VASTGELEGD = `(vastgelegd_op at time zone 'Europe/Amsterdam')::date`;

const KOLOMMEN = [
  `alter table verdeelregel add column if not exists geldt_van date`,
  `alter table verdeelregel add column if not exists ingetrokken boolean not null default false`,
  `alter table verdeelregel add column if not exists vastgelegd_op timestamptz not null default now()`,
  `alter table verdeelregel drop constraint if exists verdeelregel_niet_met_terugwerkende_kracht`,
  `alter table verdeelregel add constraint verdeelregel_niet_met_terugwerkende_kracht
     check (geldt_van is null or geldt_van >= ${VASTGELEGD})`,
  `alter table verdeelregel drop constraint if exists verdeelregel_intrekken_vooraf`,
  `alter table verdeelregel add constraint verdeelregel_intrekken_vooraf
     check (not ingetrokken or (soort = 'geen' and geldt_van is not null and geldt_van > ${VASTGELEGD}))`,
];

// Een check kent de rol niet, en de beheerrol mag wel een begin zonder dag en een regel op wijk vastleggen (`inrichten`).
const VAN_DE_GEMEENTE = [
  `create or replace function verdeelregel_van_de_gemeente() returns trigger
   language plpgsql
   set search_path = pg_catalog, public
   as $$
   begin
     if current_user = 'teambeheer_' || substring(current_database() from '^gemeente_(.+)$') then
       if new.geldt_van is null then
         raise exception 'een verdeelregel van de gemeente heeft een ingangsdag (ADR-0052)';
       end if;
       if new.soort = 'wijk' then
         raise exception 'op wijk is nog niet te kiezen: een melding uit het portaal heeft geen wijkcode (ADR-0052)';
       end if;
     end if;
     return new;
   end
   $$`,
  `create or replace trigger verdeelregel_van_de_gemeente before insert on verdeelregel
     for each row execute function verdeelregel_van_de_gemeente()`,
];

const WIJZIGING = `create or replace view verdeelregel_wijziging with (security_barrier = true) as
  select g.id, g.tijdstip, g.actor, g.actortype, g.soort, w->>'team' as team, w->>'soort' as verdeling,
    (w->>'geldt_van')::date as geldt_van, coalesce((w->>'ingetrokken')::boolean, false) as ingetrokken
  from inrichting_geschiedenis g cross join lateral (select coalesce(g.nieuw, g.oud) as w) x
  where g.tabel = 'verdeelregel'`;

// Dezelfde grens als `onverdeeld` in verdeel-opslag.ts: die pakt een melding met een tijdstip van ontvangst en zonder regel in de geschiedenis van
// toewijzingen. De andere meldingen zonder consulent wijst de teamleider toe.
const ONVERDEELD = `create or replace view onverdeelde_melding with (security_barrier = true) as
  select m.team,
    (count(*) filter (where v.nog))::int as te_verdelen,
    (count(*) filter (where not v.nog))::int as voor_teamleider
  from melding m
  cross join lateral (select m.ontvangen_op is not null
    and not exists (select 1 from toewijzing t where t.melding = m.id) as nog) v
  where m.status = 'nieuw' and m.toegewezen_aan is null
  group by m.team`;

// Dezelfde regel als `beschikbaar` in wmo-melding/domain/verdelen.ts en `isAfwezigOp` in domain/afwezigheid.ts.
const BEZETTING = [
  `create or replace function verdeelbezetting(_team text, _dag date)
     returns table (doen_mee integer, afwezig integer, nooit_ingelogd integer)
   language sql
   stable
   security definer
   set search_path = pg_catalog, public
   as $$
     select (count(*) filter (where c.ingelogd and not c.weg))::int,
       (count(*) filter (where c.ingelogd and c.weg))::int,
       (count(*) filter (where not c.ingelogd))::int
     from (
       select exists (select 1 from public.ooit_ingelogd o where o.medewerker = l.medewerker) as ingelogd,
         exists (select 1 from public.afwezigheid a where a.medewerker = l.medewerker and a.van <= _dag
           and (a.tot_en_met is null or a.tot_en_met >= _dag)) as weg
       from public.teamlid l where l.team = _team and l.rol = 'consulent') c
   $$`,
  `revoke all on function verdeelbezetting(text, date) from public`,
];

const rechten = (opdrachten: readonly string[]) => `do $$
   declare
     teambeheer text := 'teambeheer_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     ${opdrachten.map((opdracht) => `execute format('${opdracht}', teambeheer);`).join('\n     ')}
   end
   $$`;

const OP = [
  ...KOLOMMEN,
  ...VAN_DE_GEMEENTE,
  WIJZIGING,
  ONVERDEELD,
  ...BEZETTING,
  rechten([
    'grant insert (id, versie, team, soort, geldt_van, ingetrokken) on verdeelregel to %I',
    'grant select on verdeelregel_wijziging, onverdeelde_melding to %I',
    'grant execute on function verdeelbezetting(text, date) to %I',
  ]),
];

// Zonder ingangsdag telt de hoogste versie. Is dat niet de versie die vandaag geldt, bijvoorbeeld na het intrekken, dan komt die er als nieuwe versie
// bovenop, met haar wijken. Dezelfde regel als `geldendeVersie` in wmo-melding/domain/verdeelregel.ts.
const VANDAAG_BOVENOP = `do $$
   declare
     _team text;
     _nu record;
     _hoogste record;
   begin
     if not exists (select 1 from information_schema.columns
         where table_schema = 'public' and table_name = 'verdeelregel' and column_name = 'geldt_van') then
       return;
     end if;
     if exists (select 1 from verdeelregel r where r.geldt_van > ${VANDAAG} and not r.ingetrokken and not exists (
         select 1 from verdeelregel l where l.team = r.team and l.geldt_van = r.geldt_van and l.versie > r.versie)) then
       raise exception 'er staat een verdeelregel gepland; terug zou die weggooien (ADR-0052)';
     end if;
     for _team in select distinct team from verdeelregel where geldt_van is not null loop
       select * into _hoogste from verdeelregel where team = _team order by versie desc limit 1;
       select g.* into _nu from (
           select distinct on (geldt_van) * from verdeelregel
           where team = _team and (geldt_van is null or geldt_van <= ${VANDAAG}) order by geldt_van, versie desc) g
         where not g.ingetrokken order by g.geldt_van desc nulls last limit 1;
       if _nu.versie is distinct from _hoogste.versie then
         insert into verdeelregel (id, versie, team, soort)
         values (coalesce(_nu.id, _hoogste.id), _hoogste.versie + 1, _team, coalesce(_nu.soort, 'geen'));
         insert into verdeelregel_wijk (regel, versie, wijkcode, consulent)
         select w.regel, _hoogste.versie + 1, w.wijkcode, w.consulent from verdeelregel_wijk w
         where w.regel = _nu.id and w.versie = _nu.versie;
       end if;
     end loop;
   end
   $$`;

const AF = [
  VANDAAG_BOVENOP,
  'drop view if exists verdeelregel_wijziging, onverdeelde_melding',
  'drop function if exists verdeelbezetting(text, date)',
  'drop trigger if exists verdeelregel_van_de_gemeente on verdeelregel',
  'drop function if exists verdeelregel_van_de_gemeente()',
  rechten(['revoke insert on verdeelregel from %I']),
  // De checks gaan met de kolommen mee.
  `alter table verdeelregel drop column if exists geldt_van, drop column if exists ingetrokken, drop column if exists vastgelegd_op`,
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
