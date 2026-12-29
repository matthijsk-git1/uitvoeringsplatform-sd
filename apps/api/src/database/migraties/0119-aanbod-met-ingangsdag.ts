import { type Kysely, sql } from 'kysely';

// De gemeente beheert zelf haar aanbod: aanbieders, voorzieningen en producten, met een ingangsdag (R-075 in docs/context/wmo-melding/regels.md;
// ADR-0052, tweede aanvulling 2026-12-28; akkoord van Matthijs op 2026-12-28).
//
// - `voorziening_product` en `jeugdproduct` (migraties 0032 en 0049) groeien voortaan alleen, ook voor de beheerrol. Elke rij is een vastlegging met een
//   ingangsdag; per ingangsdag telt de rij met het hoogste nummer. Een rij `ingetrokken` haalt weg wat er op die dag zou ingaan. Een rij zonder
//   ingangsdag geldt vanaf het begin: dat is wat er al stond. De triggers van migratie 0083 zijn daarmee niet meer nodig.
// - Een ingangsdag ligt nooit vóór de dag van vastleggen, in Nederlandse tijd.
// - `teambeheer_<gemeente>` voegt toe aan de vier tabellen, en wijzigt alleen een naam en de laatste dag van een aanbieder. Een ingangsdag is voor die
//   rol verplicht, en een laatste dag ligt niet in het verleden. Verwijderen kan niemand met die rol.
// - Drie views voor de beheerder, zonder zaken: `aanbod_wijziging` (wie, wanneer en wat; de geschiedenis zelf blijft dicht), `aangeboden_product` (hoeveel
//   besluiten er per product en ingangsdatum op een antwoord wachten) en `aanvraag_per_voorziening` (hoeveel aanvragen er zijn, en zonder besluit).
//
// Terug blijft per product over wat er vandaag geldt; staat er iets gepland, dan weigert Down.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const VANDAAG = `(now() at time zone 'Europe/Amsterdam')::date`;
const VASTGELEGD = `(vastgelegd_op at time zone 'Europe/Amsterdam')::date`;

/** De producttabellen, met waar een product bij hoort: een voorziening, en bij Jeugd ook de aanbieder. */
const PRODUCTEN = { voorziening_product: ['voorziening'], jeugdproduct: ['voorziening', 'aanbieder'] } as const;
type Producttabel = keyof typeof PRODUCTEN;
const TABELLEN = Object.keys(PRODUCTEN) as Producttabel[];

const kolommen = (tabel: Producttabel) => [
  `alter table ${tabel} add column if not exists id bigint generated always as identity`,
  `alter table ${tabel} add column if not exists geldt_van date`,
  `alter table ${tabel} add column if not exists ingetrokken boolean not null default false`,
  `alter table ${tabel} add column if not exists vastgelegd_op timestamptz not null default now()`,
  `alter table ${tabel} drop constraint if exists ${tabel}_pkey`,
  `alter table ${tabel} add constraint ${tabel}_pkey primary key (id)`,
  `alter table ${tabel} drop constraint if exists ${tabel}_niet_met_terugwerkende_kracht`,
  `alter table ${tabel} add constraint ${tabel}_niet_met_terugwerkende_kracht
     check (geldt_van is null or geldt_van >= ${VASTGELEGD})`,
  `alter table ${tabel} drop constraint if exists ${tabel}_laatste_dag_na_ingang`,
  `alter table ${tabel} add constraint ${tabel}_laatste_dag_na_ingang
     check (geldt_van is null or laatste_dag is null or laatste_dag >= geldt_van)`,
  `alter table ${tabel} drop constraint if exists ${tabel}_intrekken_vooraf`,
  `alter table ${tabel} add constraint ${tabel}_intrekken_vooraf
     check (not ingetrokken or (geldt_van is not null and geldt_van > ${VASTGELEGD} and laatste_dag is null))`,
  // Na een herhaald Terug en Op telt het nummer door: de geschiedenis groeit alleen, en noemt elke rij bij haar nummer.
  `select setval(pg_get_serial_sequence('${tabel}', 'id'), greatest(
     (select coalesce(max(id), 0) from ${tabel}),
     (select coalesce(max((coalesce(nieuw, oud)->>'id')::bigint), 0) from inrichting_geschiedenis where tabel = '${tabel}')) + 1, false)`,
];

const GROEIT_ALLEEN = `
  create or replace function product_groeit_alleen() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    raise exception '% op %: een product verandert nooit, een wijziging is een nieuwe rij (ADR-0052)', tg_op, tg_table_name;
  end
  $$`;

// De check kent de rol niet, en de beheerrol mag wel een begin zonder dag of een laatste dag in het verleden vastleggen (`inrichten`).
const VOORAF = `
  create or replace function aanbod_van_vandaag_of_later() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  declare
    _nieuw jsonb := to_jsonb(new);
    _oud jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  begin
    if current_user <> 'teambeheer_' || substring(current_database() from '^gemeente_(.+)$') then
      return new;
    end if;
    if _nieuw ? 'geldt_van' and _nieuw->>'geldt_van' is null then
      raise exception 'een product van de gemeente heeft een ingangsdag (ADR-0052)';
    end if;
    if (_nieuw->>'laatste_dag')::date < ${VANDAAG} and _nieuw->>'laatste_dag' is distinct from _oud->>'laatste_dag' then
      raise exception 'een laatste dag ligt niet in het verleden (ADR-0052)';
    end if;
    return new;
  end
  $$`;

const lijst = (namen: readonly string[]) => namen.map((n) => `'${n}'`).join(', ');

/** De triggers van de geschiedenis (migratie 0065), met deze sleutel. */
const vastleggen = (tabel: Producttabel, sleutel: readonly string[]) => [
  `create or replace trigger inrichting_vastleggen after insert or delete on ${tabel}
     for each row execute function inrichting_vastleggen(${lijst(sleutel)})`,
  `create or replace trigger inrichting_vastleggen_wijzigen after update on ${tabel}
     for each row when (old.* is distinct from new.*) execute function inrichting_vastleggen(${lijst(sleutel)})`,
];

const TRIGGERS = [
  `drop trigger if exists voorziening_product_blijft on voorziening_product`,
  `drop trigger if exists jeugdproduct_blijft on jeugdproduct`,
  `drop function if exists product_blijft_bij_gebruik()`,
  ...TABELLEN.flatMap((tabel) => [
    `create or replace trigger product_groeit_alleen before update or delete on ${tabel}
       for each row execute function product_groeit_alleen()`,
    ...vastleggen(tabel, [...PRODUCTEN[tabel], 'id']),
  ]),
  ...[...TABELLEN, 'aanbieder'].map(
    (tabel) => `create or replace trigger aanbod_van_vandaag_of_later before insert or update on ${tabel}
       for each row execute function aanbod_van_vandaag_of_later()`,
  ),
];

const WIJZIGING = `create or replace view aanbod_wijziging with (security_barrier = true) as
  select g.id, g.tijdstip, g.actor, g.actortype, g.soort, g.tabel, r.voorziening, r.aanbieder, r.naam, r.agb_code, r.categorie, r.code,
    r.geldt_van, r.laatste_dag, coalesce(r.ingetrokken, false) as ingetrokken,
    g.oud->>'naam' as naam_oud, (g.oud->>'laatste_dag')::date as laatste_dag_oud
  from inrichting_geschiedenis g
  cross join lateral (select
      case when g.tabel = 'voorziening' then w->>'id' else w->>'voorziening' end as voorziening,
      case when g.tabel = 'aanbieder' then w->>'id' else w->>'aanbieder' end as aanbieder,
      w->>'naam' as naam, w->>'agb_code' as agb_code, w->>'categorie' as categorie, w->>'code' as code,
      (w->>'geldt_van')::date as geldt_van, (w->>'laatste_dag')::date as laatste_dag, (w->>'ingetrokken')::boolean as ingetrokken
    from (select coalesce(g.nieuw, g.oud) as w) x) r
  where g.tabel in ('aanbieder', 'voorziening', 'voorziening_product', 'jeugdproduct')`;

// Dezelfde grens als `aangeboden_ondertekening` (migratie 0117) en de lijsten van de besluitvormers.
const AANGEBODEN = `create or replace view aangeboden_product with (security_barrier = true) as
  select 'wmo' as domein, a.voorziening, ab.aanbieder, ab.categorie, ab.code, c.ingangsdatum, count(*)::int as aantal
  from aanbieding ab
  join aanvraag a on a.id = ab.aanvraag
  join conceptbeschikking c on c.aanvraag = ab.aanvraag and c.volgnummer = ab.volgnummer
  where ab.volgnummer = (select max(l.volgnummer) from conceptbeschikking l where l.aanvraag = ab.aanvraag)
    and not exists (select 1 from beschikking b where b.aanvraag = ab.aanvraag)
    and not exists (select 1 from aanvraagintrekking i where i.aanvraag = ab.aanvraag)
    and not exists (select 1 from toets t
      where t.aanvraag = ab.aanvraag and t.volgnummer = ab.volgnummer and t.uitkomst = 'teruggestuurd')
  group by a.voorziening, ab.aanbieder, ab.categorie, ab.code, c.ingangsdatum
  union all
  select 'jeugd', a.voorziening, c.aanbieder, ab.categorie, ab.code, c.ingangsdatum, count(*)::int
  from jeugdaanbieding ab
  join jeugdaanvraag a on a.id = ab.aanvraag
  join jeugdbesluitconcept c on c.aanvraag = ab.aanvraag and c.versie = ab.concept
  where ab.concept = (select max(l.versie) from jeugdbesluitconcept l where l.aanvraag = ab.aanvraag)
    and ab.beoordeling = (select max(o.versie) from jeugdbeoordeling o where o.aanvraag = ab.aanvraag)
    and not exists (select 1 from jeugdbesluit b where b.aanvraag = ab.aanvraag)
    and not exists (select 1 from jeugdintrekking i where i.aanvraag = ab.aanvraag)
    and not exists (select 1 from jeugdterugsturing t
      where t.aanvraag = ab.aanvraag and t.concept = ab.concept and t.beoordeling = ab.beoordeling)
  group by a.voorziening, c.aanbieder, ab.categorie, ab.code, c.ingangsdatum`;

const AANVRAGEN = `create or replace view aanvraag_per_voorziening with (security_barrier = true) as
  select 'wmo' as domein, a.voorziening, count(*)::int as aantal,
    (count(*) filter (where not exists (select 1 from beschikking b where b.aanvraag = a.id)
      and not exists (select 1 from aanvraagintrekking i where i.aanvraag = a.id)))::int as zonder_besluit
  from aanvraag a group by a.voorziening
  union all
  select 'jeugd', a.voorziening, count(*)::int,
    (count(*) filter (where not exists (select 1 from jeugdbesluit b where b.aanvraag = a.id)
      and not exists (select 1 from jeugdintrekking i where i.aanvraag = a.id)))::int
  from jeugdaanvraag a group by a.voorziening`;

const VIEWS = 'aanbod_wijziging, aangeboden_product, aanvraag_per_voorziening';

const rechten = (opdrachten: readonly string[]) => `do $$
   declare
     teambeheer text := 'teambeheer_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     ${opdrachten.map((opdracht) => `execute format('${opdracht}', teambeheer);`).join('\n     ')}
   end
   $$`;

const PRODUCTKOLOMMEN = 'voorziening, aanbieder, categorie, code, geldt_van, laatste_dag, ingetrokken';

const OP = [
  ...TABELLEN.flatMap(kolommen),
  GROEIT_ALLEEN,
  VOORAF,
  ...TRIGGERS,
  WIJZIGING,
  AANGEBODEN,
  AANVRAGEN,
  rechten([
    ...TABELLEN.map((tabel) => `grant insert (${PRODUCTKOLOMMEN}) on ${tabel} to %I`),
    'grant insert (id, naam), update (naam) on voorziening to %I',
    'grant insert (id, naam, agb_code), update (naam, laatste_dag) on aanbieder to %I',
    `grant select on ${VIEWS} to %I`,
  ]),
];

/** De rij die vandaag geldt, volgens dezelfde regel als `geldendOp`; bij Terug gaan de andere weg. */
const alleenVandaag = (tabel: Producttabel) => {
  const sleutel = PRODUCTEN[tabel];
  const zelfde = (a: string, b: string) => sleutel.map((k) => `${a}.${k} = ${b}.${k}`).join(' and ');
  return `do $$
   begin
     if not exists (select 1 from information_schema.columns
         where table_schema = 'public' and table_name = '${tabel}' and column_name = 'geldt_van') then
       return;
     end if;
     drop trigger if exists product_groeit_alleen on ${tabel};
     if exists (select 1 from ${tabel} p where p.geldt_van > ${VANDAAG} and not p.ingetrokken
         and not exists (select 1 from ${tabel} l where ${zelfde('l', 'p')} and l.geldt_van = p.geldt_van and l.id > p.id)) then
       raise exception 'er staat een wijziging van een product gepland; terug zou die weggooien (ADR-0052)';
     end if;
     delete from ${tabel} where id not in (
       select distinct on (${sleutel.map((k) => `g.${k}`).join(', ')}) g.id from (
           select distinct on (${sleutel.join(', ')}, geldt_van) * from ${tabel}
           where geldt_van is null or geldt_van <= ${VANDAAG}
           order by ${sleutel.join(', ')}, geldt_van, id desc) g
         where not g.ingetrokken
         order by ${sleutel.map((k) => `g.${k}`).join(', ')}, g.geldt_van desc nulls last);
   end
   $$`;
};

// Terug naar migratie 0083: een product in gebruik gaat niet weg, en de rest kan weer wijzigen.
const BLIJFT = `
  create or replace function product_blijft_bij_gebruik() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  declare
    _gebruikt boolean;
  begin
    if tg_table_name = 'jeugdproduct' then
      select exists (select 1 from jeugdbesluitconcept c join jeugdaanvraag a on a.id = c.aanvraag
                     where a.voorziening = old.voorziening and c.aanbieder = old.aanbieder)
          or exists (select 1 from jeugdaanbiedertoewijzing t join jeugdaanvraag a on a.id = t.aanvraag
                     where a.voorziening = old.voorziening and t.aanbieder = old.aanbieder)
        into _gebruikt;
    else
      select exists (select 1 from aanbieding b join aanvraag a on a.id = b.aanvraag where a.voorziening = old.voorziening)
          or exists (select 1 from toewijzing_aanbieder t join aanvraag a on a.id = t.aanvraag where a.voorziening = old.voorziening)
        into _gebruikt;
    end if;
    if _gebruikt then
      raise exception 'een besluit of toewijzing gebruikt het product %: geef het een laatste dag (ADR-0051)', old.code;
    end if;
    return case tg_op when 'DELETE' then old else new end;
  end
  $$`;

const AF = [
  `drop view if exists ${VIEWS}`,
  ...TABELLEN.map(alleenVandaag),
  rechten([
    ...TABELLEN.flatMap((tabel) => [`revoke insert on ${tabel} from %I`]),
    'revoke insert, update on voorziening from %I',
    'revoke insert, update on aanbieder from %I',
  ]),
  ...[...TABELLEN, 'aanbieder'].map((tabel) => `drop trigger if exists aanbod_van_vandaag_of_later on ${tabel}`),
  `drop function if exists aanbod_van_vandaag_of_later()`,
  `drop function if exists product_groeit_alleen()`,
  ...TABELLEN.flatMap((tabel) => [
    ...vastleggen(tabel, PRODUCTEN[tabel]),
    // Met de kolommen gaan de checks en de sleutel op het nummer mee.
    `alter table ${tabel} drop column if exists id, drop column if exists geldt_van, drop column if exists ingetrokken,
       drop column if exists vastgelegd_op`,
    `alter table ${tabel} drop constraint if exists ${tabel}_pkey`,
    `alter table ${tabel} add constraint ${tabel}_pkey primary key (${PRODUCTEN[tabel].join(', ')})`,
  ]),
  BLIJFT,
  `create or replace trigger voorziening_product_blijft before delete or update of voorziening on voorziening_product
     for each row execute function product_blijft_bij_gebruik()`,
  `create or replace trigger jeugdproduct_blijft before delete or update of voorziening, aanbieder on jeugdproduct
     for each row execute function product_blijft_bij_gebruik()`,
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
