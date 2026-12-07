import { type Kysely, sql } from 'kysely';

// De geschiedenis van teams, lidmaatschappen en medewerkers, en een trigger die elke wijziging vastlegt (R-023;
// ADR-0035, BH5 B en BH6 B). De stand blijft in `team`, `teamlid` en `medewerker`; de bestaande code leest die zoals
// nu. Per tabel een geschiedenis waaraan alleen wordt toegevoegd, met tijdstip, actor, actortype, soort wijziging en
// de waarden erna. Toegang volgt altijd uit de stand van nu (ADR-0015).
//
// Wie wat wijzigt, langs welk pad ook (LES-0009):
// - De beheerroutes (stap 4 van het plan) zetten in hun transactie `uitvoeringsplatform.actor` (het `sub` van de
//   beheerder) en `uitvoeringsplatform.doel` (`toegang inrichten`) met `set_config(..., true)`. Actortype `medewerker`.
// - Zonder actor: alleen de beheerrol, de eigenaar van de tabel (`scripts/lokaal.sh`, de testdrivers, de
//   integratietests). Actor `current_user`, actortype `beheer`, doel `toegang inrichten` (R-005).
// - Elke andere rol zonder actor: een fout, zodat niets ongemerkt verandert.
//
// Twee functies. `teambeheer_vastleggen` is de trigger en draait met de rechten van wie wijzigt: alleen zo is
// `current_user` de rol die wijzigt. Zij roept `teambeheer_schrijven` aan, die van de beheerrol is en met haar rechten
// draait (SECURITY DEFINER): alleen die schrijft de geschiedenis en de auditregel. Ze werkt alleen binnen een trigger
// (`pg_trigger_depth`), en toetst dat de stand klopt met wat ze vastlegt; geen enkele rol krijgt rechten op de
// geschiedenis zelf. Een trigger op de geschiedenis weigert wijzigen, verwijderen en legen, ook voor de beheerrol.
// [A] De beheerrol is eigenaar en kan triggers uitzetten; dat valt onder M6 in `werkvoorraad.md` (na de PoC).
//
// Een sleutel verandert niet (`team.id`, `medewerker.id`, en bij `teamlid` alle drie de kolommen): verwijderen en
// toevoegen, zodat de geschiedenis per sleutel klopt. Een update zonder verschil legt niets vast. Legen (TRUNCATE)
// van de drie tabellen weigert een trigger: dat zou geen rij-trigger afvuren.
//
// Herstel (LES-0009, LES-0014): `pg_dump` zet de triggers na de gegevens; het terugzetten van een back-up vuurt de
// trigger dus niet af en schrijft geen geschiedenis of audit. De geschiedenis komt terug zoals in de back-up.
//
// De rijen van vóór deze migratie krijgen één rij `beginstand`, zonder tijdstip of actor: wanneer ze ontstonden, weet
// niemand meer [A]. Geen auditregel daarbij: het is geen wijziging, en binnen een herstel zou een auditregel van de
// migratie een ID kunnen nemen dat een bewaarde regel van na de back-up nodig heeft. Up slaagt ook op een schema dat
// al nieuw is en neemt geen eigen transactie (LES-0014).

const geschiedenis = (tabel: string, kolommen: string) => `
  create table if not exists ${tabel}_geschiedenis (
    id bigserial primary key,
    tijdstip timestamptz,
    soort text not null,
    actor text,
    actortype text,
    ${kolommen},
    constraint ${tabel}_geschiedenis_soort_geldig
      check (soort in ('beginstand', 'toevoegen', 'wijzigen', 'verwijderen')),
    constraint ${tabel}_geschiedenis_actor_geldig check (
      (soort = 'beginstand' and tijdstip is null and actor is null and actortype is null)
      or (soort <> 'beginstand' and tijdstip is not null and actor is not null
        and actortype in ('medewerker', 'beheer')))
  )`;

const TABELLEN = [
  geschiedenis('team', 'team text not null, naam text'),
  geschiedenis('teamlid', 'team text not null, medewerker text not null, rol text not null'),
  geschiedenis('medewerker', 'medewerker text not null, weergavenaam text'),
];

const VASTLEGGEN = `
  create or replace function teambeheer_vastleggen() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  declare
    _rij jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
    _soort text := case tg_op when 'INSERT' then 'toevoegen' when 'UPDATE' then 'wijzigen' else 'verwijderen' end;
    _actor text := nullif(current_setting('uitvoeringsplatform.actor', true), '');
    _doel text := nullif(current_setting('uitvoeringsplatform.doel', true), '');
    _actortype text := 'medewerker';
  begin
    if tg_op = 'UPDATE' and (tg_table_name = 'teamlid' or to_jsonb(old)->>'id' <> to_jsonb(new)->>'id') then
      raise exception 'de sleutel van % verandert niet: verwijder de rij en voeg een nieuwe toe (ADR-0035)',
        tg_table_name;
    end if;
    if _actor is null then
      if current_user <> (select pg_get_userbyid(c.relowner) from pg_class c where c.oid = tg_relid) then
        raise exception 'wijziging van % zonder actor: alleen de beheerrol mag dat (ADR-0035)', tg_table_name;
      end if;
      _actor := current_user;
      _actortype := 'beheer';
      _doel := coalesce(_doel, 'toegang inrichten');
    end if;
    if _doel is distinct from 'toegang inrichten' then
      raise exception 'wijziging van % met een ander doel dan toegang inrichten (R-005, ADR-0035)', tg_table_name;
    end if;
    perform teambeheer_schrijven(tg_table_name, _soort, _actor, _actortype, _doel, _rij);
    return null;
  end
  $$`;

const SCHRIJVEN = `
  create or replace function teambeheer_schrijven(
    _tabel text, _soort text, _actor text, _actortype text, _doel text, _rij jsonb) returns void
  language plpgsql
  security definer
  set search_path = pg_catalog, public
  as $$
  declare
    _object text;
    _bestaat boolean;
  begin
    if pg_trigger_depth() < 1 then
      raise exception 'alleen de trigger op team, teamlid en medewerker schrijft de geschiedenis (ADR-0035)';
    end if;
    if _tabel = 'team' then
      _object := _rij->>'id';
      _bestaat := exists (select 1 from team t where t.id = _object and t.naam = _rij->>'naam');
    elsif _tabel = 'teamlid' then
      _object := _rij->>'team';
      _bestaat := exists (select 1 from teamlid l
        where l.team = _object and l.medewerker = _rij->>'medewerker' and l.rol = _rij->>'rol');
    elsif _tabel = 'medewerker' then
      _object := _rij->>'id';
      _bestaat := exists (select 1 from medewerker m where m.id = _object and m.weergavenaam = _rij->>'weergavenaam');
    else
      raise exception 'geen geschiedenis voor %', _tabel;
    end if;
    -- De stand moet kloppen met wat de trigger meldt: een toegevoegde of gewijzigde rij staat er, een verwijderde niet.
    if _bestaat <> (_soort <> 'verwijderen') then
      raise exception 'de geschiedenis van % klopt niet met de stand (ADR-0035)', _tabel;
    end if;

    if _tabel = 'team' then
      insert into team_geschiedenis (tijdstip, soort, actor, actortype, team, naam)
      values (now(), _soort, _actor, _actortype, _object,
        case when _soort = 'verwijderen' then null else _rij->>'naam' end);
    elsif _tabel = 'teamlid' then
      insert into teamlid_geschiedenis (tijdstip, soort, actor, actortype, team, medewerker, rol)
      values (now(), _soort, _actor, _actortype, _object, _rij->>'medewerker', _rij->>'rol');
    else
      insert into medewerker_geschiedenis (tijdstip, soort, actor, actortype, medewerker, weergavenaam)
      values (now(), _soort, _actor, _actortype, _object,
        case when _soort = 'verwijderen' then null else _rij->>'weergavenaam' end);
    end if;

    -- Alleen interne ID's in de audit; de naam staat alleen in de geschiedenis (BE-I2).
    insert into audit (gemeente, actor, actortype, handeling, objecttype, object_id, doel)
    values (coalesce(substring(current_database() from '^gemeente_(.+)$'), current_database()),
      _actor, _actortype, _soort, _tabel, _object, _doel);
  end
  $$`;

const ALLEEN_TOEVOEGEN = `
  create or replace function teambeheer_alleen_toevoegen() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    raise exception '% op %: de geschiedenis groeit alleen (ADR-0035)', tg_op, tg_table_name;
  end
  $$`;

const NIET_LEGEN = `
  create or replace function teambeheer_niet_legen() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    raise exception 'legen van % kan niet: dat laat geen geschiedenis na (ADR-0035)', tg_table_name;
  end
  $$`;

const triggers = (tabel: string) => [
  `create or replace trigger ${tabel}_vastleggen after insert or delete on ${tabel}
     for each row execute function teambeheer_vastleggen()`,
  `create or replace trigger ${tabel}_vastleggen_wijzigen after update on ${tabel}
     for each row when (old.* is distinct from new.*) execute function teambeheer_vastleggen()`,
  `create or replace trigger ${tabel}_niet_legen before truncate on ${tabel}
     for each statement execute function teambeheer_niet_legen()`,
  `create or replace trigger ${tabel}_geschiedenis_alleen_toevoegen before update or delete on ${tabel}_geschiedenis
     for each row execute function teambeheer_alleen_toevoegen()`,
  `create or replace trigger ${tabel}_geschiedenis_niet_legen before truncate on ${tabel}_geschiedenis
     for each statement execute function teambeheer_alleen_toevoegen()`,
];

// Een rij `beginstand` per rij die nog geen geschiedenis heeft; nog eens draaien voegt niets toe.
const BEGINSTAND = [
  `insert into team_geschiedenis (soort, team, naam)
     select 'beginstand', t.id, t.naam from team t
     where not exists (select 1 from team_geschiedenis g where g.team = t.id)`,
  `insert into teamlid_geschiedenis (soort, team, medewerker, rol)
     select 'beginstand', l.team, l.medewerker, l.rol from teamlid l
     where not exists (select 1 from teamlid_geschiedenis g
       where g.team = l.team and g.medewerker = l.medewerker and g.rol = l.rol)`,
  `insert into medewerker_geschiedenis (soort, medewerker, weergavenaam)
     select 'beginstand', m.id, m.weergavenaam from medewerker m
     where not exists (select 1 from medewerker_geschiedenis g where g.medewerker = m.id)`,
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste DDL uit deze migratie, geen invoer
  for (const ddl of TABELLEN) await sql.raw(ddl).execute(db);
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste DDL uit deze migratie, geen invoer
  for (const functie of [SCHRIJVEN, VASTLEGGEN, ALLEEN_TOEVOEGEN, NIET_LEGEN]) await sql.raw(functie).execute(db);
  // Alleen de trigger roept haar aan; geen rol krijgt rechten op de geschiedenis (BE-T2).
  await sql`revoke all on function teambeheer_schrijven(text, text, text, text, text, jsonb) from public`.execute(db);
  // Eerst de beginstand, dan de triggers: een rij beginstand is geen wijziging.
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste SQL uit deze migratie, geen invoer
  for (const insert of BEGINSTAND) await sql.raw(insert).execute(db);
  for (const tabel of ['team', 'teamlid', 'medewerker']) {
    // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste DDL uit deze migratie, geen invoer
    for (const ddl of triggers(tabel)) await sql.raw(ddl).execute(db);
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  for (const tabel of ['team', 'teamlid', 'medewerker']) {
    // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste DDL uit deze migratie, geen invoer
    await sql.raw(`drop trigger if exists ${tabel}_vastleggen on ${tabel}`).execute(db);
    // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste DDL uit deze migratie, geen invoer
    await sql.raw(`drop trigger if exists ${tabel}_vastleggen_wijzigen on ${tabel}`).execute(db);
    // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste DDL uit deze migratie, geen invoer
    await sql.raw(`drop trigger if exists ${tabel}_niet_legen on ${tabel}`).execute(db);
    // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste DDL uit deze migratie, geen invoer
    await sql.raw(`drop table if exists ${tabel}_geschiedenis`).execute(db);
  }
  await sql`drop function if exists teambeheer_vastleggen()`.execute(db);
  await sql`drop function if exists teambeheer_schrijven(text, text, text, text, text, jsonb)`.execute(db);
  await sql`drop function if exists teambeheer_alleen_toevoegen()`.execute(db);
  await sql`drop function if exists teambeheer_niet_legen()`.execute(db);
}
