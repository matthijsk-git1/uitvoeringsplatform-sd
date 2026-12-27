import { type Kysely, sql } from 'kysely';

// De aanvraag bijzondere bijstand (R-060 en R-062 in docs/context/inkomen/regels.md; ADR-0047, optie 3A; ADR-0050; akkoord van Matthijs op
// 2026-12-24, en op 2026-12-26 om te bouwen). Een eigen context met eigen tabellen: elke naam begint met `inkomen`, en geen ervan verwijst naar
// een tabel van de Wmo of Jeugd. Gedeeld zijn de persoon, de herkomst, het team en de reeks met zaaknummers.
//
// - `inkomensaanvraag`: de zaak, met de ene inwoner om wie het gaat. De beslistermijn staat er niet in; die wordt afgeleid (R-061).
//   `buiten_de_route` is de uitkomst op de dag van aanvraag: een latere wijziging van de regel verandert haar niet.
// - `inkomensfeit`: wat er gold en sinds wanneer (`geldt_vanaf`), en wanneer de gemeente het hoorde (`bekend_op`). Een correctie wijst het feit
//   aan dat ze vervangt; dat is van dezelfde aanvraag en dezelfde soort, en wordt hoogstens één keer vervangen. De soorten `teruggave` en
//   `toevoeging ingetrokken` komen met de stap die ze gebruikt.
// - `inkomensrekening`: het rekeningnummer. Het hoogste volgnummer geldt.
// - Alleen `inkomen_<gemeente>` leest en voegt toe; niemand wijzigt of verwijdert. De vernietiger leest alleen de kolom met de persoon (R-071).
//
// Up weigert als een rol ontbreekt, zoals 0086. Herhaalbaar en zonder eigen transactie (LES-0014).

const TABELLEN = [
  `create table if not exists inkomensaanvraag (
    id text primary key,
    zaaknummer text not null default volgend_zaaknummer(),
    team text not null references team (id),
    weg text not null,
    kostensoort text not null,
    ontvangen_op timestamptz not null,
    datum_van_ontvangst date not null,
    persoon text not null references persoon (id),
    koppelgrond text not null,
    koppelherkomst text not null references herkomst (id),
    buiten_de_route text[] not null,
    instemming_portaal_op timestamptz,
    inzending uuid,
    constraint inkomensaanvraag_zaaknummer_uniek unique (zaaknummer),
    constraint inkomensaanvraag_zaaknummer_geldig check (zaaknummer ~ '^[0-9]{4}-[0-9]{6,}$'),
    constraint inkomensaanvraag_weg_geldig check (weg in ('portaal')),
    constraint inkomensaanvraag_kostensoort_geldig check (kostensoort in ('eigen bijdrage rechtsbijstand')),
    constraint inkomensaanvraag_datum_klopt
      check (datum_van_ontvangst = (ontvangen_op at time zone 'Europe/Amsterdam')::date),
    constraint inkomensaanvraag_koppelgrond_geldig check (koppelgrond in ('gelijk BSN', 'geen bestaande persoon met dit BSN')),
    constraint inkomensaanvraag_buiten_de_route_geldig check (buiten_de_route <@
      array['niet alleenstaand', 'jonger dan 21', 'pensioenleeftijd', 'leeftijd niet te bepalen'])
  )`,
  `create unique index if not exists inkomensaanvraag_inzending on inkomensaanvraag (inzending)`,
  `create index if not exists inkomensaanvraag_persoon on inkomensaanvraag (persoon)`,
  `create table if not exists inkomensfeit (
    aanvraag text not null references inkomensaanvraag (id),
    volgnummer integer not null,
    soort text not null,
    bedrag integer,
    getoonde_grens integer,
    leefvorm text,
    geldt_vanaf date not null,
    bekend_op date not null,
    vervangt integer,
    herkomst text not null,
    vastgelegd_door text not null,
    vastgelegd_op timestamptz not null,
    constraint inkomensfeit_pkey primary key (aanvraag, volgnummer),
    constraint inkomensfeit_soort_per_nummer unique (aanvraag, volgnummer, soort),
    constraint inkomensfeit_vervangt_dezelfde_soort
      foreign key (aanvraag, vervangt, soort) references inkomensfeit (aanvraag, volgnummer, soort),
    constraint inkomensfeit_een_keer_vervangen unique (aanvraag, vervangt),
    constraint inkomensfeit_vervangt_eerder check (vervangt < volgnummer),
    constraint inkomensfeit_volgnummer_geldig check (volgnummer >= 1),
    -- Per soort precies de velden die erbij horen.
    constraint inkomensfeit_waarde_geldig check (coalesce(case soort
      when 'eigen bijdrage' then bedrag >= 0 and getoonde_grens is null and leefvorm is null
      when 'inkomen' then bedrag >= 0 and getoonde_grens is null and leefvorm is null
      when 'vermogen' then getoonde_grens >= 0 and coalesce(bedrag > getoonde_grens, true) and leefvorm is null
      when 'leefvorm' then leefvorm in ('alleen', 'met partner', 'met kind', 'met anderen')
        and bedrag is null and getoonde_grens is null
      end, false)),
    constraint inkomensfeit_herkomst_geldig check (herkomst in ('inwoner', 'medewerker')),
    constraint inkomensfeit_door_gevuld check (btrim(vastgelegd_door) <> ''),
    constraint inkomensfeit_bekend_niet_later
      check (bekend_op <= (vastgelegd_op at time zone 'Europe/Amsterdam')::date)
  )`,
  `create table if not exists inkomensrekening (
    aanvraag text not null references inkomensaanvraag (id),
    volgnummer integer not null,
    rekeningnummer text not null,
    herkomst text not null,
    vastgelegd_door text not null,
    vastgelegd_op timestamptz not null,
    constraint inkomensrekening_pkey primary key (aanvraag, volgnummer),
    constraint inkomensrekening_volgnummer_geldig check (volgnummer >= 1),
    constraint inkomensrekening_nummer_geldig check (rekeningnummer ~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{1,30}$'),
    constraint inkomensrekening_herkomst_geldig check (herkomst in ('inwoner', 'medewerker')),
    constraint inkomensrekening_door_gevuld check (btrim(vastgelegd_door) <> '')
  )`,
] as const;

const RECHTEN = `
  do $$
  declare
    gemeente text := substring(current_database() from '^gemeente_(.+)$');
    inkomen text := 'inkomen_' || gemeente;
    rol text;
  begin
    foreach rol in array array[inkomen, 'vernietiger_' || gemeente] loop
      if not exists (select from pg_roles where rolname = rol) then
        raise exception 'rol % ontbreekt: draai eerst het commando "rollen --voer-uit" van de API (ADR-0050)', rol;
      end if;
    end loop;
    execute format('grant select, insert on inkomensaanvraag, inkomensfeit, inkomensrekening to %I', inkomen);
    -- Wat gedeeld is: een persoon zoeken of toevoegen, en het team voor een nieuwe aanvraag.
    execute format('grant select, insert on persoon to %I', inkomen);
    execute format('grant insert on herkomst to %I', inkomen);
    execute format('grant select (id, domein) on team to %I', inkomen);
    execute format('grant select (inkomensteam) on gemeente_instelling to %I', inkomen);
    execute format('grant usage on sequence zaaknummer_reeks to %I', inkomen);
    execute format('grant select (persoon) on inkomensaanvraag to %I', 'vernietiger_' || gemeente);
  end
  $$`;

const RECHTEN_TERUG = `
  do $$
  declare
    inkomen text := 'inkomen_' || substring(current_database() from '^gemeente_(.+)$');
  begin
    if to_regclass('public.inkomensaanvraag') is not null then
      if exists (select 1 from inkomensaanvraag) then
        raise exception 'er zijn aanvragen bijzondere bijstand; de tabellen gaan niet weg (ADR-0047)';
      end if;
    end if;
    execute format('revoke all on persoon, herkomst, team, gemeente_instelling from %I', inkomen);
    execute format('revoke usage on sequence zaaknummer_reeks from %I', inkomen);
  end
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of [...TABELLEN, RECHTEN]) await sql.raw(opdracht).execute(db);
}

// Terug kan alleen zolang er geen aanvraag is; die zou anders stil verdwijnen.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  await sql.raw(RECHTEN_TERUG).execute(db);
  for (const tabel of ['inkomensrekening', 'inkomensfeit', 'inkomensaanvraag']) {
    await db.schema.dropTable(tabel).ifExists().execute();
  }
}
