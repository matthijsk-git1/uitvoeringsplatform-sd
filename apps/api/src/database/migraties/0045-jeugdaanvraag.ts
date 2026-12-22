import { type Kysely, sql } from 'kysely';

// De eerste tabellen van Jeugd (R-037, R-039 en R-041 in docs/context/jeugd/regels.md; ADR-0042, ADR-0043). Een eigen
// context met eigen tabellen: elke naam begint met `jeugd`, en geen ervan verwijst naar een tabel van de Wmo. Gedeeld zijn
// de persoon, de herkomst en het team.
//
// - `jeugdaanvraag`: de zaak. De beslistermijn staat er niet in; die wordt afgeleid (R-038).
// - `jeugdbetrokkenheid`: het kind als `jeugdige` en de ouder als `aanvrager`, elk precies één keer per aanvraag, met waarop
//   de koppeling rust, zoals `betrokkenheid` bij de Wmo (ADR-0024).
// - `jeugdbevoegdheid`: de vaststelling van één toets van het gezag. Bewijs, geen toegang: geen enkele query leest er
//   bevoegdheid uit. Zonder aanvraag bij het tonen van de kinderen en bij een geweigerde aanvraag.
// - De app-rol leest en voegt toe; ze wijzigt en verwijdert niets.
// - `gemeente_instelling.jeugdteam`: het Jeugdteam waar een aanvraag terechtkomt. Leeg betekent dat de gemeente geen
//   aanvragen jeugdhulp aanneemt. De migratie maakt zelf geen team: dat schrijft een auditregel (migratie 0026), ook bij elk
//   herstel van een oudere back-up.
// - `nagebootste_gezagsbron_aanwijzing`: wat de nagebootste bron over een testkind zegt, zoals
//   `nagebootste_keten_aanwijzing` (migratie 0033). De sleutel is het nummer van de persoonslijst in de testset, geen BSN.
//   Alleen de beheerrol schrijft. De app-rol leest, want de API stelt de vraag. Vervalt met de nabootsing.
//
// De vernietiger leest alleen de kolommen met een persoon, om te weten of Jeugd hem nog kent (R-036). Up weigert als zijn
// rol ontbreekt, zoals 0039. Herhaalbaar en zonder eigen transactie (LES-0014).

const TABELLEN = [
  `create table if not exists jeugdaanvraag (
    id text primary key,
    team text not null references team (id),
    weg text not null,
    ontvangen_op timestamptz not null,
    datum_van_ontvangst date not null,
    voorziening text not null,
    hulpvraag text not null,
    instemming_portaal_op timestamptz,
    constraint jeugdaanvraag_weg_geldig check (weg in ('portaal')),
    constraint jeugdaanvraag_datum_klopt
      check (datum_van_ontvangst = (ontvangen_op at time zone 'Europe/Amsterdam')::date),
    constraint jeugdaanvraag_voorziening_geldig check (voorziening in ('jeugdhulp-ambulant')),
    constraint jeugdaanvraag_hulpvraag_gevuld check (btrim(hulpvraag) <> '')
  )`,
  `create table if not exists jeugdbetrokkenheid (
    aanvraag text not null references jeugdaanvraag (id),
    rol text not null,
    persoon text not null references persoon (id),
    koppelgrond text not null,
    koppelherkomst text not null references herkomst (id),
    constraint jeugdbetrokkenheid_pkey primary key (aanvraag, rol),
    constraint jeugdbetrokkenheid_een_rol_per_persoon unique (aanvraag, persoon),
    constraint jeugdbetrokkenheid_rol_geldig check (rol in ('jeugdige', 'aanvrager'))
  )`,
  `create index if not exists jeugdbetrokkenheid_persoon on jeugdbetrokkenheid (persoon)`,
  `create table if not exists jeugdbevoegdheid (
    id text primary key,
    ouder text not null references persoon (id),
    jeugdige text not null references persoon (id),
    aanvraag text references jeugdaanvraag (id),
    handeling text not null,
    bron text not null,
    antwoord text not null,
    uitkomst text not null,
    tijdstip timestamptz not null,
    constraint jeugdbevoegdheid_twee_personen check (ouder <> jeugdige),
    constraint jeugdbevoegdheid_handeling_gevuld check (btrim(handeling) <> ''),
    constraint jeugdbevoegdheid_bron_gevuld check (btrim(bron) <> ''),
    constraint jeugdbevoegdheid_antwoord_geldig check (antwoord in ('eenhoofdig ouderlijk gezag',
      'gezamenlijk ouderlijk gezag', 'gezamenlijk gezag', 'voogdij', 'niet te bepalen', 'tijdelijk geen gezag',
      'bron niet bereikbaar')),
    constraint jeugdbevoegdheid_uitkomst_geldig
      check (uitkomst in ('bevoegd', 'niet bevoegd', 'niet ondersteund', 'bron niet bereikbaar')),
    constraint jeugdbevoegdheid_stil_is_dicht
      check (antwoord <> 'bron niet bereikbaar' or uitkomst = 'bron niet bereikbaar')
  )`,
  `create index if not exists jeugdbevoegdheid_jeugdige on jeugdbevoegdheid (jeugdige)`,
  `create index if not exists jeugdbevoegdheid_ouder on jeugdbevoegdheid (ouder)`,
  `create table if not exists nagebootste_gezagsbron_aanwijzing (
    kind text primary key,
    antwoord text not null,
    gezagsdragers text[] not null default '{}',
    constraint nagebootste_gezagsbron_kind_geen_bsn check (kind ~ '^Lg[0-9]{2}_[0-9]+$'),
    constraint nagebootste_gezagsbron_antwoord_geldig check (antwoord in ('eenhoofdig ouderlijk gezag',
      'gezamenlijk ouderlijk gezag', 'gezamenlijk gezag', 'voogdij', 'niet te bepalen', 'tijdelijk geen gezag',
      'niet bereikbaar'))
  )`,
  `alter table gemeente_instelling add column if not exists jeugdteam text references team (id)`,
] as const;

const GRANTS = `
  do $$
  declare
    gemeente text := substring(current_database() from '^gemeente_(.+)$');
    app text := 'app_' || gemeente;
    vernietiger text := 'vernietiger_' || gemeente;
  begin
    if not exists (select from pg_roles where rolname = vernietiger) then
      raise exception 'rol % ontbreekt: het init-script van postgres maakt hem bij een leeg volume (pnpm infra:down)',
        vernietiger;
    end if;
    execute format('grant select, insert on jeugdaanvraag, jeugdbetrokkenheid, jeugdbevoegdheid to %I', app);
    execute format('grant select on nagebootste_gezagsbron_aanwijzing to %I', app);
    execute format('grant select (persoon) on jeugdbetrokkenheid to %I', vernietiger);
    execute format('grant select (ouder, jeugdige) on jeugdbevoegdheid to %I', vernietiger);
  end
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  for (const opdracht of [...TABELLEN, GRANTS]) {
    // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
    await sql.raw(opdracht).execute(db);
  }
}

// Terug kan alleen zolang er geen aanvraag jeugdhulp en geen vaststelling is; die zouden anders stil verdwijnen.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    do $$
    begin
      if to_regclass('public.jeugdaanvraag') is not null then
        if exists (select 1 from jeugdaanvraag) or exists (select 1 from jeugdbevoegdheid) then
          raise exception 'er zijn aanvragen jeugdhulp of vaststellingen; de tabellen gaan niet weg (ADR-0042)';
        end if;
      end if;
    end
    $$`.execute(db);
  await sql`alter table gemeente_instelling drop column if exists jeugdteam`.execute(db);
  for (const tabel of [
    'nagebootste_gezagsbron_aanwijzing',
    'jeugdbevoegdheid',
    'jeugdbetrokkenheid',
    'jeugdaanvraag',
  ]) {
    await db.schema.dropTable(tabel).ifExists().execute();
  }
}
