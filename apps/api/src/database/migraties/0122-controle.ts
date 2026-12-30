import { type Kysely, sql } from 'kysely';

// De beheerder zet zelf een controle aan, met een ingangsdag (R-078 in docs/context/wmo-melding/regels.md; ADR-0052, aanvulling 2026-12-29, deel 3; akkoord
// van Matthijs op 2026-12-29).
//
// - `controle` vervangt drie kolommen van `gemeente_instelling` (migraties 0029 en 0067). Eén rij per vastlegging; er verandert of verdwijnt nooit iets,
//   ook niet door de beheerrol. Per controle en ingangsdag telt de rij met het hoogste nummer. Een rij zonder `aan` haalt weg wat er op die dag zou
//   ingaan; dat kan alleen voor een dag die nog moet komen. Zonder rij staat een controle aan.
// - `aan` is altijd de strenge kant: `toets` aan is `altijd`, en `andere-vaststeller` en `alleen-voor-jezelf` aan is wat eerst `false` was in
//   `voorbereider_mag_vaststellen` en `melden_namens_ander`.
// - Een ingangsdag ligt nooit vóór de dag van vastleggen, in Nederlandse tijd.
// - Elke rij geeft een regel in de geschiedenis van de inrichting en in de audit (ADR-0051), met de beheerder als actor.
// - `teambeheer_<gemeente>` leest en voegt toe, en kiest het nummer en het tijdstip niet zelf. Ze zet een controle alleen aan: uitzetten, of intrekken wat
//   gepland staat, vraagt een tweede persoon (ADR-0052). De rol van de toepassing leest alleen.
// - Voor de beheerder, zonder zaken: de view `controle_wijziging` (wie, wanneer en wat) en de functie `aangeboden_per_toets` (hoeveel besluiten van de Wmo
//   er met en zonder toets zijn aangeboden en nog op een antwoord wachten).
// - `inrichting_laatst_gewijzigd` (migratie 0078) geeft de laatste wijziging per controle: ze horen bij twee onderdelen van het scherm.
//
// Wat er stond, komt mee als eerste rij, met een regel `beginstand` in de geschiedenis: van wie en wanneer weet niemand. Bij Terug gaan de waarden van
// vandaag weer naar de kolommen; staat er iets gepland, dan kan dat niet zonder verlies, en weigert Down.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const VANDAAG = `(now() at time zone 'Europe/Amsterdam')::date`;
const VASTGELEGD = `(vastgelegd_op at time zone 'Europe/Amsterdam')::date`;

const TABEL = `
  create table if not exists controle (
    id bigint generated always as identity primary key,
    controle text not null,
    geldt_van date not null default ${VANDAAG},
    aan boolean,
    vastgelegd_op timestamptz not null default now(),
    constraint controle_geldig check (controle in ('toets', 'andere-vaststeller', 'alleen-voor-jezelf')),
    constraint controle_niet_met_terugwerkende_kracht check (geldt_van >= ${VASTGELEGD}),
    constraint controle_intrekken_vooraf check (aan is not null or geldt_van > ${VASTGELEGD})
  )`;

/** Per controle de kolom waar ze stond, en hoe `aan` daarin staat. */
const KOLOMMEN = [
  {
    controle: 'toets',
    kolom: 'toets',
    aan: `toets = 'altijd'`,
    terug: `case when nu.aan then 'altijd' else 'nooit' end`,
  },
  {
    controle: 'andere-vaststeller',
    kolom: 'voorbereider_mag_vaststellen',
    aan: 'not voorbereider_mag_vaststellen',
    terug: 'not nu.aan',
  },
  { controle: 'alleen-voor-jezelf', kolom: 'melden_namens_ander', aan: 'not melden_namens_ander', terug: 'not nu.aan' },
] as const;

const overnemen = ({ controle, kolom, aan }: (typeof KOLOMMEN)[number]) => `do $$
   begin
     if exists (select 1 from information_schema.columns
         where table_schema = 'public' and table_name = 'gemeente_instelling' and column_name = '${kolom}') then
       insert into controle (controle, aan)
       select '${controle}', ${aan} from gemeente_instelling
       where not exists (select 1 from controle where controle = '${controle}');
     end if;
   end
   $$`;

// Na een herhaald Terug en Op telt het nummer door: de geschiedenis groeit alleen, en noemt elke rij bij haar nummer.
const NUMMER_NA_DE_GESCHIEDENIS = `
  select setval(pg_get_serial_sequence('controle', 'id'), greatest(
    (select coalesce(max(id), 0) from controle),
    (select coalesce(max(split_part(object, '/', 2)::bigint), 0) from inrichting_geschiedenis where tabel = 'controle')) + 1, false)`;

const BEGINSTAND = `
  insert into inrichting_geschiedenis (soort, tabel, object, nieuw)
  select 'beginstand', 'controle', c.controle || '/' || c.id, to_jsonb(c) from controle c
  where not exists (select 1 from inrichting_geschiedenis g
    where g.tabel = 'controle' and g.object = c.controle || '/' || c.id)`;

const FUNCTIES = [
  `create or replace function controle_groeit_alleen() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    raise exception '% op %: een controle verandert nooit, een wijziging is een nieuwe rij (ADR-0052)', tg_op, tg_table_name;
  end
  $$`,
  // Een check kent de rol niet, en de beheerrol mag een controle wel uitzetten (`inrichten`).
  `create or replace function controle_van_de_gemeente() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    if new.aan is not true and current_user = 'teambeheer_' || substring(current_database() from '^gemeente_(.+)$') then
      raise exception 'een controle uitzetten vraagt een tweede persoon (ADR-0052)';
    end if;
    return new;
  end
  $$`,
];

const TRIGGERS = [
  `create or replace trigger controle_groeit_alleen before update or delete on controle
     for each row execute function controle_groeit_alleen()`,
  `create or replace trigger controle_van_de_gemeente before insert on controle
     for each row execute function controle_van_de_gemeente()`,
  // De drie triggers van elke tabel met inrichting (ADR-0051, migratie 0065).
  `create or replace trigger inrichting_vastleggen after insert or delete on controle
     for each row execute function inrichting_vastleggen('controle', 'id')`,
  `create or replace trigger inrichting_vastleggen_wijzigen after update on controle
     for each row when (old.* is distinct from new.*) execute function inrichting_vastleggen('controle', 'id')`,
  `create or replace trigger inrichting_niet_legen before truncate on controle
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

const WIJZIGING = `create or replace view controle_wijziging with (security_barrier = true) as
  select c.id, c.controle, c.geldt_van, c.aan, g.tijdstip, g.actor, g.actortype
  from controle c
  join inrichting_geschiedenis g on g.tabel = 'controle' and g.object = c.controle || '/' || c.id`;

// Dezelfde grens als het deel over de Wmo in `aangeboden_ondertekening` (migratie 0117). Een functie en geen view: een view op deze tabellen houdt het
// terugdraaien van oudere migraties tegen.
const AANGEBODEN = [
  `create or replace function aangeboden_per_toets() returns table (toets text, aantal integer)
   language sql
   stable
   security definer
   set search_path = pg_catalog, public
   as $$
  select ab.toets, count(*)::int
  from public.aanbieding ab
  where ab.toets is not null
    and ab.volgnummer = (select max(c.volgnummer) from public.conceptbeschikking c where c.aanvraag = ab.aanvraag)
    and not exists (select 1 from public.beschikking b where b.aanvraag = ab.aanvraag)
    and not exists (select 1 from public.aanvraagintrekking i where i.aanvraag = ab.aanvraag)
    and not exists (select 1 from public.toets t
      where t.aanvraag = ab.aanvraag and t.volgnummer = ab.volgnummer and t.uitkomst = 'teruggestuurd')
  group by ab.toets
   $$`,
  `revoke all on function aangeboden_per_toets() from public`,
];

/** De view van migratie 0078; met `perControle` staat de controle als veld bij de tabel `controle`. */
const laatstGewijzigd = (
  perControle: boolean,
) => `create or replace view inrichting_laatst_gewijzigd with (security_barrier = true) as
  select g.tabel, null::text as veld, max(g.tijdstip) as tijdstip
  from inrichting_geschiedenis g
  where g.soort <> 'beginstand' and g.tabel not in ('gemeente_instelling'${perControle ? `, 'controle'` : ''})
  group by g.tabel
  union all
  select g.tabel, v.veld, max(g.tijdstip)
  from inrichting_geschiedenis g cross join lateral jsonb_object_keys(coalesce(g.nieuw, g.oud)) v (veld)
  where g.soort <> 'beginstand' and g.tabel = 'gemeente_instelling' and g.oud->v.veld is distinct from g.nieuw->v.veld
  group by g.tabel, v.veld${
    perControle
      ? `
  union all
  select g.tabel, split_part(g.object, '/', 1), max(g.tijdstip)
  from inrichting_geschiedenis g
  where g.soort <> 'beginstand' and g.tabel = 'controle'
  group by g.tabel, split_part(g.object, '/', 1)`
      : ''
  }`;

const RECHTEN = `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select on controle to %I, %I', 'app_' || gemeente, 'teambeheer_' || gemeente);
     execute format('grant insert (controle, geldt_van, aan) on controle to %I', 'teambeheer_' || gemeente);
     execute format('grant select on controle_wijziging to %I', 'teambeheer_' || gemeente);
     execute format('grant execute on function aangeboden_per_toets() to %I', 'teambeheer_' || gemeente);
   end
   $$`;

const OP = [
  TABEL,
  ...geschiedenis([...INRICHTING, 'controle'], true),
  NUMMER_NA_DE_GESCHIEDENIS,
  ...KOLOMMEN.map(overnemen),
  // Eerst de beginstand, dan de triggers: een rij beginstand is geen wijziging.
  BEGINSTAND,
  ...FUNCTIES,
  ...TRIGGERS,
  WIJZIGING,
  ...AANGEBODEN,
  laatstGewijzigd(true),
  RECHTEN,
  `alter table gemeente_instelling ${KOLOMMEN.map((k) => `drop column if exists ${k.kolom}`).join(', ')}`,
];

// Terug zet de waarden van vandaag neer, volgens dezelfde regel als `staatAan`: per ingangsdag telt de laatste rij, en zonder `aan` telt de dag niet mee.
// De trigger op de instelling legt dat vast als een wijziging door de beheerrol.
const TERUG = `do $$
   begin
     if to_regclass('public.controle') is null then
       return;
     end if;
     if exists (select 1 from controle c where c.geldt_van > ${VANDAAG} and c.aan is not null
         and not exists (select 1 from controle l where l.controle = c.controle and l.geldt_van = c.geldt_van and l.id > c.id)) then
       raise exception 'er staat een wijziging van een controle gepland; terug zou die weggooien (ADR-0052)';
     end if;
     ${KOLOMMEN.map(
       (k) => `update gemeente_instelling i set ${k.kolom} = ${k.terug}
       from (select l.aan from (
           select distinct on (geldt_van) geldt_van, aan from controle
           where controle = '${k.controle}' and geldt_van <= ${VANDAAG} order by geldt_van, id desc) l
         where l.aan is not null order by l.geldt_van desc limit 1) nu;`,
     ).join('\n     ')}
   end
   $$`;

const AF = [
  // Zonder rij staat een controle aan.
  `alter table gemeente_instelling add column if not exists toets text not null default 'altijd'`,
  `alter table gemeente_instelling alter column toets drop default`,
  `alter table gemeente_instelling drop constraint if exists gemeente_instelling_toets_geldig`,
  `alter table gemeente_instelling add constraint gemeente_instelling_toets_geldig check (toets in ('altijd', 'nooit'))`,
  `alter table gemeente_instelling add column if not exists voorbereider_mag_vaststellen boolean not null default false`,
  `alter table gemeente_instelling add column if not exists melden_namens_ander boolean not null default false`,
  TERUG,
  laatstGewijzigd(false),
  'drop function if exists aangeboden_per_toets()',
  'drop view if exists controle_wijziging',
  'drop table if exists controle',
  'drop function if exists controle_groeit_alleen()',
  'drop function if exists controle_van_de_gemeente()',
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
