import { type Kysely, sql } from 'kysely';

// De beheerder kiest vanaf hoeveel dagen een termijn op `let op` staat, met een ingangsdag (R-077 in docs/context/wmo-melding/regels.md; ADR-0052,
// aanvulling 2026-12-29, deel 2; akkoord van Matthijs op 2026-12-28).
//
// - `signaalgrens`: één rij per vastlegging; er verandert of verdwijnt nooit iets, ook niet door de beheerrol. Per termijn en ingangsdag telt de rij met
//   het hoogste nummer. Een rij zonder aantal dagen haalt weg wat er op die dag zou ingaan; dat kan alleen voor een dag die nog moet komen. Zonder rij
//   geldt het aantal uit `signaalgrens/domain/signaalgrens.ts`; de laagste en de hoogste staan daar ook.
// - Een ingangsdag ligt nooit vóór de dag van vastleggen, in Nederlandse tijd.
// - Elke rij geeft een regel in de geschiedenis van de inrichting en in de audit (ADR-0051), met de beheerder als actor.
// - `teambeheer_<gemeente>` leest en voegt toe, en kiest het nummer en het tijdstip niet zelf. De rol van de toepassing en die van Inkomen lezen alleen.
// - Voor de beheerder, zonder zaken en zonder namen: de view `signaalgrens_wijziging` (wie, wanneer en wat) en de functie `lopende_termijnen` (van elke
//   zaak waarvan die termijn loopt de begindag, met een aantal). Ze telt met de rechten van de eigenaar, zoals `verdeelbezetting` (migratie 0120):
//   `teambeheer_<gemeente>` mag de zaken zelf niet lezen (BE-I1). De database rekent geen einddatum uit; dat doet het domein.
//
// Terug laat overal het vaste aantal gelden; geldt er iets anders of staat er iets gepland, dan weigert Down.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const VANDAAG = `(now() at time zone 'Europe/Amsterdam')::date`;
const VASTGELEGD = `(vastgelegd_op at time zone 'Europe/Amsterdam')::date`;

const TABEL = `
  create table if not exists signaalgrens (
    id bigint generated always as identity primary key,
    termijn text not null,
    geldt_van date not null default ${VANDAAG},
    dagen integer,
    vastgelegd_op timestamptz not null default now(),
    constraint signaalgrens_termijn_geldig
      check (termijn in ('wmo-onderzoek', 'wmo-beslissen', 'jeugd-beslissen', 'inkomen-beslissen')),
    constraint signaalgrens_dagen_binnen_de_grenzen
      check (case when termijn = 'wmo-beslissen' then dagen between 3 and 10 else dagen between 7 and 28 end),
    constraint signaalgrens_niet_met_terugwerkende_kracht check (geldt_van >= ${VASTGELEGD}),
    constraint signaalgrens_intrekken_vooraf check (dagen is not null or geldt_van > ${VASTGELEGD})
  )`;

// Na een herhaald Terug en Op telt het nummer door: de geschiedenis groeit alleen, en noemt elke rij bij haar nummer.
const NUMMER_NA_DE_GESCHIEDENIS = `
  select setval(pg_get_serial_sequence('signaalgrens', 'id'), greatest(
    (select coalesce(max(id), 0) from signaalgrens),
    (select coalesce(max(split_part(object, '/', 2)::bigint), 0) from inrichting_geschiedenis where tabel = 'signaalgrens')) + 1, false)`;

const GROEIT_ALLEEN = `
  create or replace function signaalgrens_groeit_alleen() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    raise exception '% op %: een signaalgrens verandert nooit, een wijziging is een nieuwe rij (ADR-0052)', tg_op, tg_table_name;
  end
  $$`;

const TRIGGERS = [
  `create or replace trigger signaalgrens_groeit_alleen before update or delete on signaalgrens
     for each row execute function signaalgrens_groeit_alleen()`,
  // De drie triggers van elke tabel met inrichting (ADR-0051, migratie 0065).
  `create or replace trigger inrichting_vastleggen after insert or delete on signaalgrens
     for each row execute function inrichting_vastleggen('termijn', 'id')`,
  `create or replace trigger inrichting_vastleggen_wijzigen after update on signaalgrens
     for each row when (old.* is distinct from new.*) execute function inrichting_vastleggen('termijn', 'id')`,
  `create or replace trigger inrichting_niet_legen before truncate on signaalgrens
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

const WIJZIGING = `create or replace view signaalgrens_wijziging with (security_barrier = true) as
  select s.id, s.termijn, s.geldt_van, s.dagen, g.tijdstip, g.actor, g.actortype
  from signaalgrens s
  join inrichting_geschiedenis g on g.tabel = 'signaalgrens' and g.object = s.termijn || '/' || s.id`;

// Dezelfde grens als de lijsten van de domeinen: een onderzoek zonder verstrekt verslag en zonder aanvraag (R-002 en R-013), een aanvraag Wmo tot de
// melding is afgerond (R-027), en bij Jeugd en Inkomen tot het besluit bekend is of het dossier dicht (R-038 en R-061). Bij Inkomen ook de vraag om
// stukken: wanneer, tot wanneer, en de dag waarop alles er was (`standVanDeAanvulling` in inkomen/domain/aanvulling.ts).
const LOPEND = [
  `create or replace function lopende_termijnen(_termijn text)
     returns table (begindag date, gevraagd_op date, uiterlijk date, aangevuld_op date, aantal integer)
   language sql
   stable
   security definer
   set search_path = pg_catalog, public
   as $$
  with stuk as (
    select d.aanvraag, d.soort, (d.toegevoegd_op at time zone 'Europe/Amsterdam')::date as dag, d.toegevoegd_op as tijdstip from public.inkomensdocument d
    union all
    select o.aanvraag, o.soort, o.ontvangen_op, o.tijdstip from public.inkomensontvangst o
    union all
    select f.aanvraag, 'besluit van de Raad', f.bekend_op, f.vastgelegd_op from public.inkomensfeit f where f.soort = 'eigen bijdrage'
  ), aanvulling as (
    select v.aanvraag, v.gevraagd_op, v.uiterlijk,
      (select case when count(*) = count(e.dag) then greatest(max(e.dag), v.gevraagd_op) end
        from unnest(v.stukken) as nodig(soort)
        cross join lateral (select min(s.dag) as dag from stuk s where s.aanvraag = v.aanvraag and s.soort = nodig.soort
          and s.tijdstip >= v.tijdstip and s.dag <= ${VANDAAG}) e) as aangevuld_op
    from public.inkomensaanvulling v
  ), lopend as (
    select 'wmo-onderzoek' as termijn, m.meldingsdatum as begindag, null::date as gevraagd_op, null::date as uiterlijk, null::date as aangevuld_op
    from public.melding m
    where m.status <> 'afgerond' and not exists (select 1 from public.aanvraag a where a.melding = m.id)
      and not exists (select 1 from public.verslagversie vv join public.verslag v on v.id = vv.verslag where v.melding = m.id)
    union all
    select 'wmo-beslissen', a.aanvraagdatum, null, null, null
    from public.aanvraag a join public.melding m on m.id = a.melding
    where m.status <> 'afgerond'
    union all
    select 'jeugd-beslissen', a.datum_van_ontvangst, null, null, null
    from public.jeugdaanvraag a
    where not exists (select 1 from public.jeugdsluiting s where s.aanvraag = a.id)
      and not exists (select 1 from public.jeugdbesluit b left join public.jeugdbesluit_verzending z on z.aanvraag = b.aanvraag
        where b.aanvraag = a.id and (b.kanaal <> 'post' or z.verzonden_op is not null))
    union all
    select 'inkomen-beslissen', a.datum_van_ontvangst, v.gevraagd_op, v.uiterlijk, v.aangevuld_op
    from public.inkomensaanvraag a left join aanvulling v on v.aanvraag = a.id
    where not exists (select 1 from public.gesloten_inkomensdossier d where d.aanvraag = a.id)
      and not exists (select 1 from public.inkomensbekendmaking k where k.aanvraag = a.id)
  )
  select l.begindag, l.gevraagd_op, l.uiterlijk, l.aangevuld_op, count(*)::int
  from lopend l where l.termijn = _termijn group by l.begindag, l.gevraagd_op, l.uiterlijk, l.aangevuld_op
   $$`,
  `revoke all on function lopende_termijnen(text) from public`,
];

const RECHTEN = `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select on signaalgrens to %I, %I, %I',
       'app_' || gemeente, 'inkomen_' || gemeente, 'teambeheer_' || gemeente);
     execute format('grant insert (termijn, geldt_van, dagen) on signaalgrens to %I', 'teambeheer_' || gemeente);
     execute format('grant select on signaalgrens_wijziging to %I', 'teambeheer_' || gemeente);
     execute format('grant execute on function lopende_termijnen(text) to %I', 'teambeheer_' || gemeente);
   end
   $$`;

const OP = [
  TABEL,
  ...geschiedenis([...INRICHTING, 'signaalgrens'], true),
  NUMMER_NA_DE_GESCHIEDENIS,
  GROEIT_ALLEEN,
  ...TRIGGERS,
  WIJZIGING,
  ...LOPEND,
  RECHTEN,
];

// Dezelfde regel als `grensOp`: per ingangsdag telt de laatste rij, en zonder aantal telt de dag niet mee.
const NIETS_KWIJT = `do $$
   begin
     if to_regclass('public.signaalgrens') is null then
       return;
     end if;
     if exists (
       with per_dag as (select distinct on (termijn, geldt_van) termijn, geldt_van, dagen from signaalgrens order by termijn, geldt_van, id desc),
         telt as (select * from per_dag where dagen is not null),
         nu as (select distinct on (termijn) termijn, dagen from telt where geldt_van <= ${VANDAAG} order by termijn, geldt_van desc)
       select 1 from telt where geldt_van > ${VANDAAG}
       union all
       select 1 from nu where dagen <> case when termijn = 'wmo-beslissen' then 5 else 14 end) then
       raise exception 'er geldt een andere signaalgrens of er staat er een gepland; terug zou die weggooien (ADR-0052)';
     end if;
   end
   $$`;

const AF = [
  NIETS_KWIJT,
  'drop function if exists lopende_termijnen(text)',
  'drop view if exists signaalgrens_wijziging',
  'drop table if exists signaalgrens',
  'drop function if exists signaalgrens_groeit_alleen()',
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
