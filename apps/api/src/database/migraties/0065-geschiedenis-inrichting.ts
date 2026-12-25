import { type Kysely, sql } from 'kysely';

// De geschiedenis van de inrichting van een gemeente, en een trigger die elke wijziging vastlegt (R-050; ADR-0051, AUD-015).
// Zoals bij teams en medewerkers (migratie 0026, ADR-0035): de stand blijft in de tabellen zelf, de code leest die zoals nu, en
// alleen de trigger schrijft de geschiedenis en de auditregel. Zo laat ook een wijziging buiten de applicatie om een spoor na (LES-0009).
//
// Eén tabel voor alle inrichting, met de rij ervoor en erna als jsonb: wie, wanneer, welke tabel, en van wat naar wat. De inrichting
// bevat geen gegevens van inwoners; van een medewerker alleen het interne ID (`verdeelregel_wijk.consulent`).
//
// Wie wijzigt:
// - Zonder `uitvoeringsplatform.actor`: alleen de eigenaar van de tabel, de beheerrol. Actortype `beheer`, doel `inrichting beheren`.
// - Met die instelling (het beheerscherm van later, AUD-014): actortype `medewerker`, en alleen met het doel `inrichting beheren`. Nu heeft
//   geen enkele andere rol schrijfrechten op deze tabellen of rechten op de schrijffunctie.
// - Elke andere rol zonder actor: een fout, zodat niets ongemerkt verandert.
//
// `inrichting_vastleggen` draait met de rechten van wie wijzigt, `inrichting_schrijven` met die van de beheerrol (SECURITY DEFINER), en
// alleen binnen een trigger. Zij toetst dat de stand klopt met wat ze vastlegt. De geschiedenis zelf groeit alleen, ook voor de beheerrol.
// [A] De beheerrol is eigenaar en kan triggers uitzetten: M6 in docs/dreigingsmodel/werkvoorraad.md.
//
// Herstel: `pg_dump` zet de triggers na de gegevens. Terugzetten schrijft dus niets, en de geschiedenis komt terug zoals in de back-up. De
// auditregels van na de back-up blijven (LES-0014). De rijen van vóór deze migratie krijgen één rij `beginstand`, zonder tijdstip, actor of
// auditregel. Up slaagt ook op een schema dat al nieuw is en neemt geen eigen transactie.

/** Elke tabel met inrichting, met de kolommen van haar sleutel. Vast in deze migratie: een latere tabel krijgt een eigen migratie. */
const INRICHTING = {
  gemeente_instelling: [],
  voorziening: ['id'],
  aanbieder: ['id'],
  voorziening_product: ['voorziening'],
  jeugdproduct: ['voorziening', 'aanbieder'],
  bewaarcategorie: ['nummer'],
  verdeelregel: ['id', 'versie'],
  verdeelregel_wijk: ['regel', 'versie', 'wijkcode'],
} as const satisfies Readonly<Record<string, readonly string[]>>;
const TABELLEN = Object.keys(INRICHTING) as readonly (keyof typeof INRICHTING)[];

const lijst = TABELLEN.map((t) => `'${t}'`).join(', ');

const GESCHIEDENIS = `
  create table if not exists inrichting_geschiedenis (
    id bigserial primary key,
    tijdstip timestamptz,
    soort text not null,
    actor text,
    actortype text,
    tabel text not null,
    object text not null,
    oud jsonb,
    nieuw jsonb,
    constraint inrichting_geschiedenis_tabel_geldig check (tabel in (${lijst})),
    constraint inrichting_geschiedenis_actor_geldig check (
      (soort = 'beginstand' and tijdstip is null and actor is null and actortype is null)
      or (soort <> 'beginstand' and tijdstip is not null and actor is not null and actortype in ('medewerker', 'beheer'))),
    constraint inrichting_geschiedenis_waarden_geldig check (case soort
      when 'beginstand' then oud is null and nieuw is not null
      when 'toevoegen' then oud is null and nieuw is not null
      when 'wijzigen' then oud is not null and nieuw is not null
      when 'verwijderen' then oud is not null and nieuw is null
      else false end)
  )`;

const INDEX = `create index if not exists inrichting_geschiedenis_object on inrichting_geschiedenis (tabel, object, id)`;

// De trigger geeft de kolommen van de sleutel mee; zonder kolommen is er één rij, en dan is de tabel zelf het object.
const VASTLEGGEN = `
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
    if _doel is distinct from 'inrichting beheren' then
      raise exception 'wijziging van % met een ander doel dan inrichting beheren (R-005, ADR-0051)', tg_table_name;
    end if;
    select string_agg(coalesce(_nieuw, _oud)->>k, '/' order by n) into _object
      from unnest(tg_argv) with ordinality as sleutel(k, n);
    perform inrichting_schrijven(tg_table_name, coalesce(_object, tg_table_name), _soort, _actor, _actortype, _doel, _oud, _nieuw);
    return null;
  end
  $$`;

const SCHRIJVEN = `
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
    if _tabel not in (${lijst}) then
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

const NIET_LEGEN = `
  create or replace function inrichting_niet_legen() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    raise exception 'legen van % kan niet: dat laat geen geschiedenis na (ADR-0051)', tg_table_name;
  end
  $$`;

const ALLEEN_TOEVOEGEN = `
  create or replace function inrichting_alleen_toevoegen() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    raise exception '% op %: de geschiedenis groeit alleen (ADR-0051)', tg_op, tg_table_name;
  end
  $$`;

const triggers = (tabel: keyof typeof INRICHTING) => {
  const sleutel = INRICHTING[tabel].map((k) => `'${k}'`).join(', ');
  return [
    `create or replace trigger inrichting_vastleggen after insert or delete on ${tabel}
       for each row execute function inrichting_vastleggen(${sleutel})`,
    // Een update zonder verschil legt niets vast.
    `create or replace trigger inrichting_vastleggen_wijzigen after update on ${tabel}
       for each row when (old.* is distinct from new.*) execute function inrichting_vastleggen(${sleutel})`,
    `create or replace trigger inrichting_niet_legen before truncate on ${tabel}
       for each statement execute function inrichting_niet_legen()`,
  ];
};

const TRIGGERS_GESCHIEDENIS = [
  `create or replace trigger inrichting_alleen_toevoegen before update or delete on inrichting_geschiedenis
     for each row execute function inrichting_alleen_toevoegen()`,
  `create or replace trigger inrichting_geschiedenis_niet_legen before truncate on inrichting_geschiedenis
     for each statement execute function inrichting_alleen_toevoegen()`,
];

// Een rij `beginstand` per rij die nog geen geschiedenis heeft; nog eens draaien voegt niets toe.
const beginstand = (tabel: keyof typeof INRICHTING) => {
  const sleutel = INRICHTING[tabel];
  const object = sleutel.length === 0 ? `'${tabel}'` : sleutel.map((k) => `t.${k}::text`).join(` || '/' || `);
  return `insert into inrichting_geschiedenis (soort, tabel, object, nieuw)
     select 'beginstand', '${tabel}', ${object}, to_jsonb(t) from ${tabel} t
     where not exists (select 1 from inrichting_geschiedenis g where g.tabel = '${tabel}' and g.object = ${object})`;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste DDL uit deze migratie, geen invoer
  for (const ddl of [GESCHIEDENIS, INDEX, SCHRIJVEN, VASTLEGGEN, NIET_LEGEN, ALLEEN_TOEVOEGEN])
    await sql.raw(ddl).execute(db);
  // Alleen de trigger roept haar aan; geen andere rol krijgt rechten op de geschiedenis of op deze functie.
  await sql`revoke all on function inrichting_schrijven(text, text, text, text, text, text, jsonb, jsonb) from public`.execute(
    db,
  );
  // Eerst de beginstand, dan de triggers: een rij beginstand is geen wijziging.
  for (const tabel of TABELLEN) {
    // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste SQL uit deze migratie, geen invoer
    for (const opdracht of [beginstand(tabel), ...triggers(tabel)]) await sql.raw(opdracht).execute(db);
  }
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste DDL uit deze migratie, geen invoer
  for (const ddl of TRIGGERS_GESCHIEDENIS) await sql.raw(ddl).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  for (const tabel of TABELLEN) {
    for (const trigger of ['inrichting_vastleggen', 'inrichting_vastleggen_wijzigen', 'inrichting_niet_legen']) {
      // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste DDL uit deze migratie, geen invoer
      await sql.raw(`drop trigger if exists ${trigger} on ${tabel}`).execute(db);
    }
  }
  await sql`drop table if exists inrichting_geschiedenis`.execute(db);
  await sql`drop function if exists inrichting_vastleggen()`.execute(db);
  await sql`drop function if exists inrichting_schrijven(text, text, text, text, text, text, jsonb, jsonb)`.execute(db);
  await sql`drop function if exists inrichting_niet_legen()`.execute(db);
  await sql`drop function if exists inrichting_alleen_toevoegen()`.execute(db);
}
