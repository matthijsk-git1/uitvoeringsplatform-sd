import { type Kysely, sql } from 'kysely';

// Een tweede persoon keurt nieuw beleid voor bijzondere bijstand goed (R-080 in docs/context/wmo-melding/regels.md; ADR-0052, aanvulling 2026-12-29,
// deel 5; akkoord van Matthijs op 2026-12-29).
//
// - `voorstel` gaat over één controle, of over het hele beleid (`soort` = 'beleid', zonder controle): de zes waarden, de periode en de bron. Leeg bij
//   `eigen_drempelbedrag` of `aanvraagtermijn` betekent dat de gemeente er geen heeft.
// - `parameter.vervalt`: in deze periode is er geen eigen drempelbedrag of aanvraagtermijn meer. Een rij verandert nooit, en zonder deze rij zou een
//   oudere blijven gelden. `waarde` is dan 0.
// - `parameter.voorstel`: met welk goedgekeurd voorstel de rij kwam. `teambeheer_<gemeente>` voegt alleen een rij toe die precies in dat voorstel staat,
//   en elke naam één keer. De beheerrol heeft geen voorstel nodig: `inrichten`, `normen`, en het herstel.
// - `voorstel_stand`: het nummer van de laatste vastlegging over een controle, of over het beleid. Is die nieuwer dan het voorstel, dan gaat het niet door.
// - `beleid_wijziging`: wanneer iemand beleid vastlegde, voor welke periode en met welk voorstel. Eén regel per vastlegging, zonder de waarden.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const VANDAAG = `(now() at time zone 'Europe/Amsterdam')::date`;
/** De rol van het beheer in deze database (migratie 0027). */
const TEAMBEHEER = `'teambeheer_' || substring(current_database() from '^gemeente_(.+)$')`;

const BELEIDSKOLOMMEN = {
  geldt_tot_en_met: 'date',
  bron: 'text',
  vrijgesteld_percentage: 'integer',
  draagkrachtpercentage: 'integer',
  draagkrachtperiode: 'integer',
  drempelbedrag_toepassen: 'boolean',
  eigen_drempelbedrag: 'integer',
  aanvraagtermijn: 'integer',
} as const;
const KOLOMMEN = Object.keys(BELEIDSKOLOMMEN);

const check = (tabel: string, naam: string, eis: string) => [
  `alter table ${tabel} drop constraint if exists ${naam}`,
  `alter table ${tabel} add constraint ${naam} check (${eis})`,
];

const WAARDE_GELDIG = `case eenheid
      when 'centen' then waarde >= 0
      when 'honderdste procent' then waarde between 0 and case naam when 'draagkrachtpercentage' then 10000 else 100000 end
      when 'maanden' then waarde between 1 and 60
      else waarde in (0, 1) end`;

const TABELLEN = [
  ...Object.entries(BELEIDSKOLOMMEN).map(
    ([kolom, soort]) => `alter table voorstel add column if not exists ${kolom} ${soort}`,
  ),
  `alter table voorstel alter column controle drop not null`,
  ...check('voorstel', 'voorstel_soort_geldig', `soort in ('uitzetten', 'intrekken', 'beleid')`),
  ...check('voorstel', 'voorstel_onderwerp_geldig', `(soort = 'beleid') = (controle is null)`),
  ...check(
    'voorstel',
    'voorstel_beleid_geldig',
    `case when soort <> 'beleid' then num_nonnulls(${KOLOMMEN.join(', ')}) = 0
      else num_nulls(${KOLOMMEN.filter((k) => k !== 'eigen_drempelbedrag' && k !== 'aanvraagtermijn').join(', ')}) = 0
        and extract(day from geldt_van) = 1 and extract(day from geldt_tot_en_met + 1) = 1 and geldt_van < geldt_tot_en_met
        and char_length(btrim(bron)) between 1 and 500
        and vrijgesteld_percentage between 0 and 100000 and draagkrachtpercentage between 0 and 10000 and draagkrachtperiode between 1 and 60
        and coalesce(eigen_drempelbedrag, 0) >= 0 and (drempelbedrag_toepassen or eigen_drempelbedrag is null)
        and coalesce(aanvraagtermijn, 1) between 1 and 60 end`,
  ),
  `alter table parameter add column if not exists vervalt boolean not null default false`,
  ...check(
    'parameter',
    'parameter_vervalt_geldig',
    `not vervalt or (naam in ('eigen drempelbedrag', 'aanvraagtermijn') and waarde = 0)`,
  ),
  ...check('parameter', 'parameter_waarde_geldig', `vervalt or ${WAARDE_GELDIG}`),
  `alter table parameter add column if not exists voorstel bigint`,
  `alter table parameter drop constraint if exists parameter_voorstel_bestaat`,
  `alter table parameter add constraint parameter_voorstel_bestaat foreign key (voorstel) references voorstel (id)`,
  `alter table parameter drop constraint if exists parameter_voorstel_een_keer`,
  `alter table parameter add constraint parameter_voorstel_een_keer unique (voorstel, naam)`,
];

/** Met `beleid` telt ook een voorstel zonder controle. */
const afhandelen = (beleid: boolean) => `
  create or replace function voorstel_afhandelen() returns trigger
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
        or _voorstel.versie <> ${beleid ? 'public.voorstel_stand(_voorstel.controle, null)' : `(select coalesce(max(c.id), 0) from public.controle c where c.controle = _voorstel.controle)`}) then
      raise exception 'een voorstel dat niet meer klopt, gaat niet door (ADR-0052)';
    end if;
    return new;
  end
  $$`;

/** De functie van migratie 0065 en 0123. Met `parameter` erbij mag ook beleid met een voorstel met het doel van wie goedkeurt. */
const vastleggen = (metVoorstel: readonly string[]) => `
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
    if _doel is distinct from (case when tg_table_name in (${metVoorstel.map((t) => `'${t}'`).join(', ')}) and _nieuw->>'voorstel' is not null
        then 'inrichting goedkeuren' else 'inrichting beheren' end) then
      raise exception 'wijziging van % met een ander doel dan inrichting beheren (R-005, ADR-0051)', tg_table_name;
    end if;
    select string_agg(coalesce(_nieuw, _oud)->>k, '/' order by n) into _object
      from unnest(tg_argv) with ordinality as sleutel(k, n);
    perform inrichting_schrijven(tg_table_name, coalesce(_object, tg_table_name), _soort, _actor, _actortype, _doel, _oud, _nieuw);
    return null;
  end
  $$`;

const FUNCTIES = [
  // De rijen van één voorstel komen na elkaar binnen: `behalve` telt die niet mee.
  `create or replace function voorstel_stand(_controle text, behalve bigint) returns bigint
  language sql stable
  set search_path = pg_catalog, public
  as $$
    select case when _controle is null
      then (select coalesce(max(p.id), 0) from public.parameter p where p.niveau = 'gemeente'
        and (behalve is null or p.voorstel is distinct from behalve))
      else (select coalesce(max(c.id), 0) from public.controle c where c.controle = _controle) end
  $$`,
  afhandelen(true),
  `create or replace function parameter_van_de_gemeente() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    if new.voorstel is null then
      if current_user is distinct from ${TEAMBEHEER} then
        return new;
      end if;
      raise exception 'nieuw beleid vraagt een tweede persoon (ADR-0052)';
    end if;
    if not exists (
        select 1 from public.voorstel v
        join public.voorstel_afhandeling a on a.voorstel = v.id and a.uitkomst = 'goedgekeurd'
        cross join lateral (select case new.naam
          when 'vrijgesteld percentage' then v.vrijgesteld_percentage
          when 'draagkrachtpercentage' then v.draagkrachtpercentage
          when 'draagkrachtperiode' then v.draagkrachtperiode
          when 'drempelbedrag toepassen' then v.drempelbedrag_toepassen::integer
          when 'eigen drempelbedrag' then v.eigen_drempelbedrag
          when 'aanvraagtermijn' then v.aanvraagtermijn end as waarde) w
        where v.id = new.voorstel and v.soort = 'beleid' and new.niveau = 'gemeente'
          and v.geldt_van = new.geldt_van and v.geldt_tot_en_met = new.geldt_tot_en_met and v.bron = new.bron
          and new.vervalt = (w.waarde is null) and new.waarde = coalesce(w.waarde, 0)
          and v.versie = public.voorstel_stand(null, new.voorstel)) then
      raise exception 'dit voorstel is niet goedgekeurd, of het gaat over iets anders (ADR-0052)';
    end if;
    return new;
  end
  $$`,
  vastleggen(['controle', 'parameter']),
  `create or replace trigger parameter_van_de_gemeente before insert on parameter
     for each row execute function parameter_van_de_gemeente()`,
];

const WIJZIGING = `create or replace view beleid_wijziging with (security_barrier = true) as
  select max(p.id) as id, p.geldt_van, p.geldt_tot_en_met, p.bron, p.voorstel, g.tijdstip, g.actor, g.actortype
  from parameter p
  join inrichting_geschiedenis g on g.tabel = 'parameter' and g.object = p.naam || '/' || to_char(p.geldt_van, 'YYYY-MM-DD') || '/' || p.id
  where p.niveau = 'gemeente'
  group by p.geldt_van, p.geldt_tot_en_met, p.bron, p.voorstel, g.tijdstip, g.actor, g.actortype`;

const RECHTEN = `do $$
   declare
     rol text := 'teambeheer_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select on beleid_wijziging to %I', rol);
     execute format('grant insert (${KOLOMMEN.join(', ')}) on voorstel to %I', rol);
     execute format('grant insert (naam, niveau, eenheid, waarde, vervalt, geldt_van, geldt_tot_en_met, bron, voorstel) on parameter to %I', rol);
   end
   $$`;

const OP = [...TABELLEN, ...FUNCTIES, WIJZIGING, RECHTEN];

const AF = [
  // Een waarde die vervalt, houdt een oudere tegen. Zonder deze kolom zou die weer gaan gelden, en dat merkt niemand.
  `do $$
   begin
     if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'parameter' and column_name = 'vervalt') then
       if exists (select 1 from parameter p join parameter q on q.naam = p.naam and not q.vervalt and q.geregistreerd_op < p.geregistreerd_op
           and q.geldt_van <= p.geldt_tot_en_met and p.geldt_van <= q.geldt_tot_en_met
           where p.vervalt and p.geldt_tot_en_met >= ${VANDAAG} and q.geldt_tot_en_met >= ${VANDAAG}) then
         raise exception 'er is een eigen drempelbedrag of aanvraagtermijn vervallen; terug zou die weer laten gelden (ADR-0052)';
       end if;
       alter table parameter disable trigger user;
       delete from parameter where vervalt;
       alter table parameter enable trigger user;
     end if;
   end
   $$`,
  'drop view if exists beleid_wijziging',
  'drop trigger if exists parameter_van_de_gemeente on parameter',
  'drop function if exists parameter_van_de_gemeente()',
  `do $$
   begin
     execute format('revoke insert (naam, niveau, eenheid, waarde, geldt_van, geldt_tot_en_met, bron) on parameter from %I',
       'teambeheer_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
  'alter table parameter drop column if exists voorstel',
  // Een check op een kolom gaat met de kolom mee.
  'alter table parameter drop column if exists vervalt',
  ...check('parameter', 'parameter_waarde_geldig', WAARDE_GELDIG),
  afhandelen(false),
  vastleggen(['controle']),
  'drop function if exists voorstel_stand(text, bigint)',
  // De voorstellen over het beleid gaan weg, zoals bij het terugdraaien van 0123 alle voorstellen. Wat in de audit staat, blijft.
  `do $$
   begin
     if to_regclass('public.voorstel') is not null then
       alter table voorstel_afhandeling disable trigger user;
       alter table voorstel disable trigger user;
       delete from voorstel_afhandeling where voorstel in (select id from voorstel where soort = 'beleid');
       delete from voorstel where soort = 'beleid';
       alter table voorstel enable trigger user;
       alter table voorstel_afhandeling enable trigger user;
       alter table voorstel drop constraint if exists voorstel_onderwerp_geldig;
       alter table voorstel drop constraint if exists voorstel_beleid_geldig;
       ${KOLOMMEN.map((k) => `alter table voorstel drop column if exists ${k};`).join('\n       ')}
       alter table voorstel alter column controle set not null;
       alter table voorstel drop constraint if exists voorstel_soort_geldig;
       alter table voorstel add constraint voorstel_soort_geldig check (soort in ('uitzetten', 'intrekken'));
     end if;
   end
   $$`,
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
