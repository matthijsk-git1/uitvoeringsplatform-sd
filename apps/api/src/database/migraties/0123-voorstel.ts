import { type Kysely, sql } from 'kysely';

// Een tweede persoon keurt goed dat een controle uitgaat (R-079 in docs/context/wmo-melding/regels.md; ADR-0052, aanvulling 2026-12-29, deel 4; akkoord van
// Matthijs op 2026-12-29).
//
// - `voorstel`: wat een beheerder voorstelt, vanaf welke dag en waarom. `versie` is de laatste vastlegging van de controle die de beheerder zag.
// - `voorstel_afhandeling`: wat ermee gebeurde, hoogstens één keer. Goedkeuren en afwijzen doet nooit wie het voorstel deed; afwijzen vraagt een reden.
//   Dat een voorstel verlopen of achterhaald is, staat nergens: dat volgt uit de dag en de controle.
// - Beide groeien alleen, ook voor de beheerrol. De actor komt uit de sessie, niet uit de opdracht. Elke rij geeft een auditregel.
// - `controle.voorstel`: met welk goedgekeurd voorstel de controle losser werd. `teambeheer_<gemeente>` zet een controle alleen uit, of trekt een geplande
//   "aan" alleen in, met een goedgekeurd voorstel van precies die inhoud, dat nog klopt en nog niet gebruikt is. Aanzetten, en een geplande "uit"
//   intrekken, kan zonder. De beheerrol heeft geen voorstel nodig: `inrichten`, en het herstel.
// - `inrichting_vastleggen` (migratie 0065) neemt ook het doel `inrichting goedkeuren` aan, alleen voor een rij van `controle` met een voorstel.
// - Geen eigen databaserol: de beheerder en de goedkeurder komen via `teambeheer_<gemeente>`. Wie wat mag, toetst de API; de database toetst dat het twee
//   verschillende personen zijn.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const VANDAAG = `(now() at time zone 'Europe/Amsterdam')::date`;
const VASTGELEGD = `(vastgelegd_op at time zone 'Europe/Amsterdam')::date`;

const TABELLEN = [
  `create table if not exists voorstel (
    id bigint generated always as identity primary key,
    controle text not null,
    soort text not null,
    geldt_van date not null,
    waarom text not null,
    versie bigint not null,
    actor text not null,
    vastgelegd_op timestamptz not null default now(),
    constraint voorstel_controle_geldig check (controle in ('toets', 'andere-vaststeller', 'alleen-voor-jezelf')),
    constraint voorstel_soort_geldig check (soort in ('uitzetten', 'intrekken')),
    constraint voorstel_waarom_geldig check (char_length(btrim(waarom)) between 1 and 1000),
    constraint voorstel_versie_geldig check (versie >= 0),
    constraint voorstel_niet_met_terugwerkende_kracht check (geldt_van >= ${VASTGELEGD}),
    constraint voorstel_intrekken_vooraf check (soort <> 'intrekken' or geldt_van > ${VASTGELEGD})
  )`,
  `create table if not exists voorstel_afhandeling (
    voorstel bigint primary key references voorstel (id),
    uitkomst text not null,
    reden text,
    actor text not null,
    vastgelegd_op timestamptz not null default now(),
    constraint voorstel_uitkomst_geldig check (uitkomst in ('goedgekeurd', 'afgewezen', 'ingetrokken')),
    constraint voorstel_reden_geldig check (
      case when uitkomst = 'afgewezen' then reden is not null and char_length(btrim(reden)) between 1 and 1000 else reden is null end)
  )`,
  `create index if not exists voorstel_per_controle on voorstel (controle, id desc)`,
  `alter table controle add column if not exists voorstel bigint`,
  `alter table controle drop constraint if exists controle_voorstel_bestaat`,
  `alter table controle add constraint controle_voorstel_bestaat foreign key (voorstel) references voorstel (id)`,
  `alter table controle drop constraint if exists controle_voorstel_een_keer`,
  `alter table controle add constraint controle_voorstel_een_keer unique (voorstel)`,
];

/** De rol van het beheer in deze database (migratie 0027). */
const TEAMBEHEER = `'teambeheer_' || substring(current_database() from '^gemeente_(.+)$')`;

const FUNCTIES = [
  `create or replace function voorstel_groeit_alleen() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    raise exception '% op %: een voorstel verandert nooit (ADR-0052)', tg_op, tg_table_name;
  end
  $$`,
  // Wie het doet, komt uit de sessie; zonder actor alleen de eigenaar van de tabel, zoals bij de inrichting (ADR-0051).
  `create or replace function voorstel_actor() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    new.actor := nullif(current_setting('uitvoeringsplatform.actor', true), '');
    if new.actor is null then
      if current_user <> (select pg_get_userbyid(c.relowner) from pg_class c where c.oid = tg_relid) then
        raise exception '% zonder actor: alleen de beheerrol mag dat (ADR-0051)', tg_table_name;
      end if;
      new.actor := current_user;
    end if;
    return new;
  end
  $$`,
  `create or replace function voorstel_afhandelen() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  declare
    _voorstel public.voorstel;
  begin
    select * into _voorstel from public.voorstel where id = new.voorstel;
    if new.uitkomst <> 'ingetrokken' and _voorstel.actor = new.actor then
      raise exception 'wie een voorstel doet, beoordeelt het niet (ADR-0052)';
    end if;
    if new.uitkomst = 'goedgekeurd' and (
        _voorstel.geldt_van < ${VANDAAG}
        or _voorstel.versie <> (select coalesce(max(c.id), 0) from public.controle c where c.controle = _voorstel.controle)) then
      raise exception 'een voorstel dat niet meer klopt, gaat niet door (ADR-0052)';
    end if;
    return new;
  end
  $$`,
  `create or replace function voorstel_auditen() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  declare
    _beheerrol boolean := nullif(current_setting('uitvoeringsplatform.actor', true), '') is null;
    _rij jsonb := to_jsonb(new);
  begin
    insert into public.audit (gemeente, actor, actortype, handeling, objecttype, object_id, doel)
    values (coalesce(substring(current_database() from '^gemeente_(.+)$'), current_database()), new.actor,
      case when _beheerrol then 'beheer' else 'medewerker' end,
      case _rij->>'uitkomst' when 'goedgekeurd' then 'goedkeuren' when 'afgewezen' then 'afwijzen' when 'ingetrokken' then 'voorstel intrekken'
        else 'voorstellen' end,
      'voorstel', coalesce(_rij->>'voorstel', _rij->>'id'),
      coalesce(nullif(current_setting('uitvoeringsplatform.doel', true), ''), 'inrichting beheren'));
    return null;
  end
  $$`,
];

/** Vervangt de functie van migratie 0122. Een check kent de rol niet. */
const VAN_DE_GEMEENTE = `
  create or replace function controle_van_de_gemeente() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    if new.voorstel is null then
      if current_user is distinct from ${TEAMBEHEER} or new.aan is true then
        return new;
      end if;
      -- Een geplande "uit" intrekken maakt de controle nooit losser.
      if new.aan is null and (select c.aan from public.controle c
          where c.controle = new.controle and c.geldt_van = new.geldt_van order by c.id desc limit 1) is false then
        return new;
      end if;
      raise exception 'een controle uitzetten vraagt een tweede persoon (ADR-0052)';
    end if;
    if not exists (
        select 1 from public.voorstel v
        join public.voorstel_afhandeling a on a.voorstel = v.id and a.uitkomst = 'goedgekeurd'
        where v.id = new.voorstel and v.controle = new.controle and v.geldt_van = new.geldt_van
          and new.aan is not distinct from (case v.soort when 'uitzetten' then false end)
          and v.versie = (select coalesce(max(c.id), 0) from public.controle c where c.controle = new.controle)) then
      raise exception 'dit voorstel is niet goedgekeurd, of het gaat over iets anders (ADR-0052)';
    end if;
    return new;
  end
  $$`;

/** De functie van migratie 0122. */
const VAN_DE_GEMEENTE_0122 = `
  create or replace function controle_van_de_gemeente() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    if new.aan is not true and current_user = ${TEAMBEHEER} then
      raise exception 'een controle uitzetten vraagt een tweede persoon (ADR-0052)';
    end if;
    return new;
  end
  $$`;

/** De functie van migratie 0065. Met `goedkeuren` mag een rij van `controle` met een voorstel ook met het doel van wie goedkeurt. */
const vastleggen = (goedkeuren: boolean) => `
  create or replace function inrichting_vastleggen() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  declare
    _oud jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
    _nieuw jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
    _soort text := case tg_op when 'INSERT' then 'toevoegen' when 'UPDATE' then 'wijzigen' else 'verwijderen' end;
    _actor text := nullif(current_setting('uitvoeringsplatform.actor', true), '');
    _doel text := nullif(current_setting('uitvoeringsplatform.doel', true), '');
    _actortype text := 'medewerker';
    _object text;
  begin
    if _actor is null then
      if current_user <> (select pg_get_userbyid(c.relowner) from pg_class c where c.oid = tg_relid) then
        raise exception 'wijziging van % zonder actor: alleen de beheerrol mag dat (ADR-0051)', tg_table_name;
      end if;
      _actor := current_user;
      _actortype := 'beheer';
      _doel := coalesce(_doel, 'inrichting beheren');
    end if;
    if _doel is distinct from ${goedkeuren ? `(case when tg_table_name = 'controle' and _nieuw->>'voorstel' is not null then 'inrichting goedkeuren' else 'inrichting beheren' end)` : `'inrichting beheren'`} then
      raise exception 'wijziging van % met een ander doel dan inrichting beheren (R-005, ADR-0051)', tg_table_name;
    end if;
    select string_agg(coalesce(_nieuw, _oud)->>k, '/' order by n) into _object
      from unnest(tg_argv) with ordinality as sleutel(k, n);
    perform inrichting_schrijven(tg_table_name, coalesce(_object, tg_table_name), _soort, _actor, _actortype, _doel, _oud, _nieuw);
    return null;
  end
  $$`;

const TRIGGERS = [
  ...['voorstel', 'voorstel_afhandeling'].flatMap((tabel) => [
    `create or replace trigger voorstel_groeit_alleen before update or delete on ${tabel}
     for each row execute function voorstel_groeit_alleen()`,
    `create or replace trigger voorstel_niet_legen before truncate on ${tabel}
     for each statement execute function voorstel_groeit_alleen()`,
    // Triggers van hetzelfde soort gaan op naam: eerst de actor, dan de toets op wie het voorstel deed.
    `create or replace trigger voorstel_a_actor before insert on ${tabel}
     for each row execute function voorstel_actor()`,
    `create or replace trigger voorstel_auditen after insert on ${tabel}
     for each row execute function voorstel_auditen()`,
  ]),
  `create or replace trigger voorstel_b_afhandelen before insert on voorstel_afhandeling
     for each row execute function voorstel_afhandelen()`,
];

const wijziging = (metVoorstel: boolean) => `create or replace view controle_wijziging with (security_barrier = true) as
  select c.id, c.controle, c.geldt_van, c.aan, g.tijdstip, g.actor, g.actortype${metVoorstel ? ', c.voorstel' : ''}
  from controle c
  join inrichting_geschiedenis g on g.tabel = 'controle' and g.object = c.controle || '/' || c.id`;

const RECHTEN = `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select on controle_wijziging, voorstel, voorstel_afhandeling to %I', 'teambeheer_' || gemeente);
     execute format('grant insert (voorstel) on controle to %I', 'teambeheer_' || gemeente);
     execute format('grant insert (controle, soort, geldt_van, waarom, versie) on voorstel to %I', 'teambeheer_' || gemeente);
     execute format('grant insert (voorstel, uitkomst, reden) on voorstel_afhandeling to %I', 'teambeheer_' || gemeente);
   end
   $$`;

const OP = [...TABELLEN, ...FUNCTIES, VAN_DE_GEMEENTE, vastleggen(true), ...TRIGGERS, wijziging(true), RECHTEN];

const AF = [
  // Een kolom gaat niet uit een view met `create or replace`.
  'drop view if exists controle_wijziging',
  'alter table if exists controle drop column if exists voorstel',
  wijziging(false),
  `do $$
   begin
     execute format('grant select on controle_wijziging to %I', 'teambeheer_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
  VAN_DE_GEMEENTE_0122,
  vastleggen(false),
  'drop table if exists voorstel_afhandeling',
  'drop table if exists voorstel',
  ...['voorstel_groeit_alleen', 'voorstel_actor', 'voorstel_afhandelen', 'voorstel_auditen'].map(
    (functie) => `drop function if exists ${functie}()`,
  ),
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
