import { type Kysely, sql } from 'kysely';

// De gemeente beheert zelf wie een besluit ondertekent, per domein en met een ingangsdag (R-074 in docs/context/wmo-melding/regels.md; ADR-0052;
// akkoord van Matthijs op 2026-12-28).
//
// - `ondertekening` vervangt zes kolommen van `gemeente_instelling` (migraties 0029, 0068 en 0096). Eén rij per vastlegging; er verandert of
//   verdwijnt nooit iets, ook niet door de beheerrol. Per domein en ingangsdag telt de rij met het hoogste nummer. Een rij `ingetrokken` haalt weg wat
//   er op die dag zou ingaan; dat kan alleen voor een dag die nog moet komen.
// - Een ingangsdag ligt nooit vóór de dag van vastleggen, in Nederlandse tijd. Dat bewaakt de database ook, naast de toepassing.
// - Elke rij geeft een regel in de geschiedenis van de inrichting en in de audit (ADR-0051), met de beheerder als actor.
// - `teambeheer_<gemeente>` leest en voegt toe, en kiest het nummer en het tijdstip niet zelf. De rol van de toepassing en die van Inkomen lezen
//   alleen.
// - Twee views voor de beheerder: `ondertekening_wijziging` (wie, wanneer en wat; de geschiedenis zelf blijft dicht) en
//   `aangeboden_ondertekening` (hoeveel besluiten er met welke ondertekening zijn aangeboden en nog op een antwoord wachten; geen zaken).
//
// Wat er stond, komt mee als eerste rij van het domein, met een regel `beginstand` in de geschiedenis: van wie en wanneer weet niemand. Bij
// Terug gaan de waarden van vandaag weer naar de kolommen; staat er iets gepland, dan kan dat niet zonder verlies, en weigert Down.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const VANDAAG = `(now() at time zone 'Europe/Amsterdam')::date`;

const TABEL = `
  create table if not exists ondertekening (
    id bigint generated always as identity primary key,
    domein text not null,
    geldt_van date not null default ${VANDAAG},
    functie text,
    mandaatbesluit text,
    ingetrokken boolean not null default false,
    vastgelegd_op timestamptz not null default now(),
    constraint ondertekening_domein_geldig check (domein in ('wmo', 'jeugd', 'inkomen')),
    constraint ondertekening_functie_gevuld check (functie is null or btrim(functie) <> ''),
    constraint ondertekening_mandaatbesluit_gevuld check (mandaatbesluit is null or btrim(mandaatbesluit) <> ''),
    constraint ondertekening_niet_met_terugwerkende_kracht
      check (geldt_van >= (vastgelegd_op at time zone 'Europe/Amsterdam')::date),
    constraint ondertekening_intrekken_vooraf check (not ingetrokken or (functie is null and mandaatbesluit is null
      and geldt_van > (vastgelegd_op at time zone 'Europe/Amsterdam')::date))
  )`;

const DOMEINEN = [
  { domein: 'wmo', functie: 'functie', mandaatbesluit: 'mandaatbesluit' },
  { domein: 'jeugd', functie: 'jeugd_functie', mandaatbesluit: 'jeugd_mandaatbesluit' },
  { domein: 'inkomen', functie: 'inkomen_functie', mandaatbesluit: 'inkomen_mandaatbesluit' },
] as const;
const KOLOMMEN = DOMEINEN.flatMap((d) => [d.functie, d.mandaatbesluit]);

// Na een herhaald Terug en Op telt het nummer door: de geschiedenis groeit alleen, en noemt elke rij bij haar nummer.
const NUMMER_NA_DE_GESCHIEDENIS = `
  select setval(pg_get_serial_sequence('ondertekening', 'id'), greatest(
    (select coalesce(max(id), 0) from ondertekening),
    (select coalesce(max(split_part(object, '/', 2)::bigint), 0) from inrichting_geschiedenis where tabel = 'ondertekening')) + 1, false)`;

const overnemen = ({ domein, functie, mandaatbesluit }: (typeof DOMEINEN)[number]) => `do $$
   begin
     if exists (select 1 from information_schema.columns
         where table_schema = 'public' and table_name = 'gemeente_instelling' and column_name = '${functie}') then
       insert into ondertekening (domein, functie, mandaatbesluit)
       select '${domein}', ${functie}, ${mandaatbesluit} from gemeente_instelling
       where coalesce(${functie}, ${mandaatbesluit}) is not null
         and not exists (select 1 from ondertekening where domein = '${domein}');
     end if;
   end
   $$`;

const BEGINSTAND = `
  insert into inrichting_geschiedenis (soort, tabel, object, nieuw)
  select 'beginstand', 'ondertekening', o.domein || '/' || o.id, to_jsonb(o) from ondertekening o
  where not exists (select 1 from inrichting_geschiedenis g
    where g.tabel = 'ondertekening' and g.object = o.domein || '/' || o.id)`;

const GROEIT_ALLEEN = `
  create or replace function ondertekening_groeit_alleen() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    raise exception '% op %: een ondertekening verandert nooit, een wijziging is een nieuwe rij (ADR-0052)', tg_op, tg_table_name;
  end
  $$`;

const TRIGGERS = [
  `create or replace trigger ondertekening_groeit_alleen before update or delete on ondertekening
     for each row execute function ondertekening_groeit_alleen()`,
  // De drie triggers van elke tabel met inrichting (ADR-0051, migratie 0065).
  `create or replace trigger inrichting_vastleggen after insert or delete on ondertekening
     for each row execute function inrichting_vastleggen('domein', 'id')`,
  `create or replace trigger inrichting_vastleggen_wijzigen after update on ondertekening
     for each row when (old.* is distinct from new.*) execute function inrichting_vastleggen('domein', 'id')`,
  `create or replace trigger inrichting_niet_legen before truncate on ondertekening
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

const WIJZIGING = `create or replace view ondertekening_wijziging with (security_barrier = true) as
  select o.id, o.domein, o.geldt_van, o.functie, o.mandaatbesluit, o.ingetrokken, g.tijdstip, g.actor, g.actortype
  from ondertekening o
  join inrichting_geschiedenis g on g.tabel = 'ondertekening' and g.object = o.domein || '/' || o.id`;

// Per domein de aanbiedingen die nog op een antwoord wachten: de laatste versie van het concept, zonder besluit, terugsturing of intrekking. Dezelfde
// grens als de lijsten van de besluitvormers (aangeboden-lezen.ts, jeugdwerk-opslag.ts en inkomenswerk-opslag.ts).
const AANGEBODEN = `create or replace view aangeboden_ondertekening with (security_barrier = true) as
  select 'wmo' as domein, ab.functie, ab.mandaatbesluit, count(*)::int as aantal
  from aanbieding ab
  where ab.toets is not null
    and ab.volgnummer = (select max(c.volgnummer) from conceptbeschikking c where c.aanvraag = ab.aanvraag)
    and not exists (select 1 from beschikking b where b.aanvraag = ab.aanvraag)
    and not exists (select 1 from aanvraagintrekking i where i.aanvraag = ab.aanvraag)
    and not exists (select 1 from toets t
      where t.aanvraag = ab.aanvraag and t.volgnummer = ab.volgnummer and t.uitkomst = 'teruggestuurd')
  group by ab.functie, ab.mandaatbesluit
  union all
  select 'jeugd', ab.functie, ab.mandaatbesluit, count(*)::int
  from jeugdaanbieding ab
  where ab.ondertekening_vastgelegd
    and ab.concept = (select max(c.versie) from jeugdbesluitconcept c where c.aanvraag = ab.aanvraag)
    and ab.beoordeling = (select max(o.versie) from jeugdbeoordeling o where o.aanvraag = ab.aanvraag)
    and not exists (select 1 from jeugdbesluit b where b.aanvraag = ab.aanvraag)
    and not exists (select 1 from jeugdintrekking i where i.aanvraag = ab.aanvraag)
    and not exists (select 1 from jeugdterugsturing t
      where t.aanvraag = ab.aanvraag and t.concept = ab.concept and t.beoordeling = ab.beoordeling)
  group by ab.functie, ab.mandaatbesluit
  union all
  select 'inkomen', ab.functie, ab.mandaatbesluit, count(*)::int
  from inkomensaanbieding ab
  where ab.versie = (select max(c.versie) from inkomensbesluitconcept c
      where c.aanvraag = ab.aanvraag and c.volgnummer = ab.volgnummer)
    and not exists (select 1 from inkomensbesluit b where b.aanvraag = ab.aanvraag and b.volgnummer = ab.volgnummer)
    and not exists (select 1 from inkomensterugsturing t
      where t.aanvraag = ab.aanvraag and t.volgnummer = ab.volgnummer and t.versie = ab.versie)
  group by ab.functie, ab.mandaatbesluit`;

const RECHTEN = `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select on ondertekening to %I, %I, %I',
       'app_' || gemeente, 'inkomen_' || gemeente, 'teambeheer_' || gemeente);
     execute format('grant insert (domein, geldt_van, functie, mandaatbesluit, ingetrokken) on ondertekening to %I',
       'teambeheer_' || gemeente);
     execute format('grant select on ondertekening_wijziging, aangeboden_ondertekening to %I', 'teambeheer_' || gemeente);
   end
   $$`;

const OP = [
  TABEL,
  ...geschiedenis([...INRICHTING, 'ondertekening'], true),
  NUMMER_NA_DE_GESCHIEDENIS,
  ...DOMEINEN.map(overnemen),
  // Eerst de beginstand, dan de triggers: een rij beginstand is geen wijziging.
  BEGINSTAND,
  GROEIT_ALLEEN,
  ...TRIGGERS,
  WIJZIGING,
  AANGEBODEN,
  RECHTEN,
  `alter table gemeente_instelling ${KOLOMMEN.map((k) => `drop column if exists ${k}`).join(', ')}`,
];

// Terug zet de waarden van vandaag neer, volgens dezelfde regel als `geldendOp`: per ingangsdag telt de laatste rij, en is die ingetrokken, dan telt de
// dag niet mee. De trigger op de instelling legt dat vast als een wijziging door de beheerrol.
const TERUG = `do $$
   begin
     if to_regclass('public.ondertekening') is null then
       return;
     end if;
     if exists (select 1 from ondertekening o where o.geldt_van > ${VANDAAG} and not o.ingetrokken
         and not exists (select 1 from ondertekening l where l.domein = o.domein and l.geldt_van = o.geldt_van and l.id > o.id)) then
       raise exception 'er staat een ondertekening gepland; terug zou die weggooien (ADR-0052)';
     end if;
     ${DOMEINEN.map(
       (d) => `update gemeente_instelling i set ${d.functie} = o.functie, ${d.mandaatbesluit} = o.mandaatbesluit
       from (select l.functie, l.mandaatbesluit from (
           select distinct on (geldt_van) geldt_van, functie, mandaatbesluit, ingetrokken from ondertekening
           where domein = '${d.domein}' and geldt_van <= ${VANDAAG} order by geldt_van, id desc) l
         where not l.ingetrokken order by l.geldt_van desc limit 1) o;`,
     ).join('\n     ')}
   end
   $$`;

const AF = [
  ...KOLOMMEN.flatMap((kolom) => [
    `alter table gemeente_instelling add column if not exists ${kolom} text`,
    `alter table gemeente_instelling drop constraint if exists gemeente_instelling_${kolom}_gevuld`,
    `alter table gemeente_instelling add constraint gemeente_instelling_${kolom}_gevuld
       check (${kolom} is null or char_length(btrim(${kolom})) > 0)`,
  ]),
  TERUG,
  `do $$
   begin
     execute format('grant select (inkomen_functie, inkomen_mandaatbesluit) on gemeente_instelling to %I',
       'inkomen_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
  'drop view if exists aangeboden_ondertekening, ondertekening_wijziging',
  'drop table if exists ondertekening',
  'drop function if exists ondertekening_groeit_alleen()',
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
