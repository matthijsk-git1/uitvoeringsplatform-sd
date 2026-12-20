import { type Kysely, sql } from 'kysely';

// Aanvraag en beschikking (R-025, R-028, R-029, R-030; ADR-0037, optie 2A en 4A; ADR-0012, aanvulling 2026-12-10).
//
// Vijf tabellen waaraan de app-rol alleen toevoegt; de stand van een conceptbeschikking wordt afgeleid (ADR-0029):
// - `aanvraag`: één per melding (PL2), voor één voorziening uit de lijst van de gemeente (PL3). In het portaal met het
//   tijdstip van ontvangst (B-007 art. 2:20); bij registreren door de consulent met de dag van ontvangst, de weg en
//   het tijdstip van registreren (R-025). De aanvraagdatum is de kalenderdag in Nederlandse tijd; een check houdt haar
//   gelijk aan het tijdstip van ontvangst, en bij registreren niet later dan de dag van registreren.
// - `conceptbeschikking`: elke keer opslaan is een nieuwe rij met een volgnummer; de laatste telt. Een concept mag
//   onvolledig zijn (R-028); aanbieden en vaststellen toetsen de inhoud in de use case.
// - `aanbieding`: de consulent biedt één versie aan, hoogstens één keer.
// - `toets`: de uitkomst op één aanbieding, hoogstens één; terugsturen met een reden (R-029).
// - `beschikking`: vastgesteld en bekendgemaakt, één per aanvraag, altijd een aangeboden versie; de volledige tekst als
//   momentopname, met de versie van het sjabloon en de instelling van de toets die gold (BS-T6). De dagtekening is de dag van bekendmaken in Nederlandse tijd (R-030).
//
// Een conceptbeschikking en een beschikking hebben geen eigen ID: ze horen bij precies één aanvraag, en de sleutel is
// de aanvraag (met het volgnummer van de versie). Het objecttype `beschikking` in de audit draagt dus het ID van de
// aanvraag [P]; zo is "één beschikking per aanvraag" een primaire sleutel en geen afspraak in code.
//
// De instelling per gemeente (ADR-0037, optie 4A): `gemeente_instelling` (één rij: de toets `altijd` of `nooit`, de
// functie voor de ondertekening en de verwijzing naar het mandaatbesluit) en `voorziening` (de lijst waaruit de
// inwoner en de consulent kiezen). Alleen de beheerrol schrijft ze; de app-rol leest ze. Deze migratie vult ze voor
// de twee testgemeenten, met synthetische inhoud (GC-156): Vlietdorp toetst altijd, Heuvelstad nooit (besluit 5). Een
// andere gemeente krijgt geen rij; zonder instelling weigert de use case. De functie en het mandaatbesluit mogen
// ontbreken: dan weigert vaststellen (GC-146). Productcodes voor het ketenbericht volgen in fase C (R-031).
//
// Een check die op een lege tekst toetst, eist ook `is not null`: `char_length(null) > 0` is onbekend, en een check
// laat onbekend door.
//
// Geen rechten voor kennisgever_<gemeente> of teambeheer_<gemeente>.
//
// Herhaalbaar en zonder eigen transactie (LES-0014): `if not exists`, en de inhoud met `on conflict do nothing`. De
// foreign keys naar `melding` staan in de nieuwe tabellen; het herstel maakt het schema opnieuw uit de back-up en
// draait daarna deze migratie, ook op een back-up van daarvóór.

const TABELLEN = [
  `create table if not exists gemeente_instelling (
    enig boolean primary key default true,
    toets text not null,
    functie text,
    mandaatbesluit text,
    constraint gemeente_instelling_een_rij check (enig),
    constraint gemeente_instelling_toets_geldig check (toets in ('altijd', 'nooit')),
    constraint gemeente_instelling_functie_gevuld check (functie is null or char_length(btrim(functie)) > 0),
    constraint gemeente_instelling_mandaatbesluit_gevuld
      check (mandaatbesluit is null or char_length(btrim(mandaatbesluit)) > 0)
  )`,
  `create table if not exists voorziening (
    id text primary key,
    naam text not null,
    constraint voorziening_id_geldig check (id ~ '^[a-z][a-z0-9-]{0,62}$'),
    constraint voorziening_naam_gevuld check (char_length(btrim(naam)) > 0)
  )`,
  `create table if not exists aanvraag (
    id text primary key,
    melding text not null references melding (id),
    voorziening text not null references voorziening (id),
    aanvraagdatum date not null,
    weg text not null,
    ontvangen_op timestamptz,
    geregistreerd_op timestamptz,
    geregistreerd_door text,
    constraint aanvraag_een_per_melding unique (melding),
    constraint aanvraag_weg_geldig check (weg in ('portaal', 'post', 'e-mail', 'balie')),
    constraint aanvraag_compleet_per_weg check (
      (weg = 'portaal' and ontvangen_op is not null and geregistreerd_op is null and geregistreerd_door is null
        and aanvraagdatum = (ontvangen_op at time zone 'Europe/Amsterdam')::date)
      or (weg <> 'portaal' and ontvangen_op is null and geregistreerd_op is not null
        and geregistreerd_door is not null
        and aanvraagdatum <= (geregistreerd_op at time zone 'Europe/Amsterdam')::date))
  )`,
  `create table if not exists conceptbeschikking (
    aanvraag text not null references aanvraag (id),
    volgnummer integer not null,
    motivering text,
    ingangsdatum date,
    einddatum date,
    omvang_volume integer,
    omvang_eenheid text,
    omvang_frequentie text,
    niet_via_berichtenverkeer boolean not null default false,
    reden_niet_via_berichtenverkeer text,
    opgeslagen_door text not null,
    opgeslagen_op timestamptz not null,
    constraint conceptbeschikking_pk primary key (aanvraag, volgnummer),
    constraint conceptbeschikking_volgnummer_geldig check (volgnummer >= 1),
    constraint conceptbeschikking_einde_na_ingang check (einddatum >= ingangsdatum),
    constraint conceptbeschikking_volume_geldig check (omvang_volume > 0),
    constraint conceptbeschikking_reden_bij_niet_via_berichtenverkeer check (
      (niet_via_berichtenverkeer and reden_niet_via_berichtenverkeer is not null
        and char_length(btrim(reden_niet_via_berichtenverkeer)) > 0)
      or (not niet_via_berichtenverkeer and reden_niet_via_berichtenverkeer is null))
  )`,
  `create table if not exists aanbieding (
    aanvraag text not null,
    volgnummer integer not null,
    aangeboden_door text not null,
    aangeboden_op timestamptz not null,
    constraint aanbieding_pk primary key (aanvraag, volgnummer),
    constraint aanbieding_versie_fk foreign key (aanvraag, volgnummer)
      references conceptbeschikking (aanvraag, volgnummer)
  )`,
  `create table if not exists toets (
    aanvraag text not null,
    volgnummer integer not null,
    uitkomst text not null,
    reden text,
    getoetst_door text not null,
    getoetst_op timestamptz not null,
    constraint toets_pk primary key (aanvraag, volgnummer),
    constraint toets_aanbieding_fk foreign key (aanvraag, volgnummer) references aanbieding (aanvraag, volgnummer),
    constraint toets_compleet check (
      (uitkomst = 'goedgekeurd' and reden is null)
      or (uitkomst = 'teruggestuurd' and reden is not null and char_length(btrim(reden)) > 0))
  )`,
  `create table if not exists beschikking (
    aanvraag text primary key references aanvraag (id),
    volgnummer integer not null,
    inhoud jsonb not null,
    sjabloonversie text not null,
    toets text not null,
    dagtekening date not null,
    bekendgemaakt_op timestamptz not null,
    vastgesteld_door text not null,
    constraint beschikking_aanbieding_fk foreign key (aanvraag, volgnummer)
      references aanbieding (aanvraag, volgnummer),
    constraint beschikking_toets_geldig check (toets in ('altijd', 'nooit')),
    constraint beschikking_sjabloonversie_gevuld check (char_length(btrim(sjabloonversie)) > 0),
    constraint beschikking_dagtekening_is_dag_van_bekendmaken
      check (dagtekening = (bekendgemaakt_op at time zone 'Europe/Amsterdam')::date)
  )`,
];

/** De synthetische instelling van de twee testgemeenten (GC-156; besluit 5 en 6). Geen echte functie of besluit. */
const INHOUD = sql`
  DO $$
  DECLARE
    gemeente text := substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    IF gemeente = 'vlietdorp' THEN
      INSERT INTO gemeente_instelling (toets, functie, mandaatbesluit)
      VALUES ('altijd', 'teammanager Wmo', 'Mandaatbesluit Vlietdorp 2026 (synthetisch)')
      ON CONFLICT DO NOTHING;
    ELSIF gemeente = 'heuvelstad' THEN
      INSERT INTO gemeente_instelling (toets, functie, mandaatbesluit)
      VALUES ('nooit', 'teammanager Wmo', 'Mandaatbesluit Heuvelstad 2026 (synthetisch)')
      ON CONFLICT DO NOTHING;
    END IF;
    IF gemeente IN ('vlietdorp', 'heuvelstad') THEN
      INSERT INTO voorziening (id, naam)
      VALUES ('hulp-bij-het-huishouden', 'hulp bij het huishouden'), ('begeleiding', 'begeleiding')
      ON CONFLICT DO NOTHING;
    END IF;
  END
  $$`;

const grants = sql`
  DO $$
  DECLARE
    rol text := 'app_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('GRANT SELECT, INSERT ON aanvraag, conceptbeschikking, aanbieding, toets, beschikking TO %I', rol);
    EXECUTE format('GRANT SELECT ON gemeente_instelling, voorziening TO %I', rol);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const tabel of TABELLEN) await sql.raw(tabel).execute(db);
  await INHOUD.execute(db);
  await grants.execute(db);
}

// De tabellen weg, in omgekeerde volgorde; mag twee keer.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  for (const tabel of [
    'beschikking',
    'toets',
    'aanbieding',
    'conceptbeschikking',
    'aanvraag',
    'voorziening',
    'gemeente_instelling',
  ]) {
    await db.schema.dropTable(tabel).ifExists().execute();
  }
}
