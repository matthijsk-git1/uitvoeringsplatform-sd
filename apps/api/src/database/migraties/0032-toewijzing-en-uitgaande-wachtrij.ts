import { type Kysely, sql } from 'kysely';

// De toewijzing aan de aanbieder en de uitgaande wachtrij (R-031, R-032, R-033; ADR-0038, optie 2A, 3A en 4A;
// ADR-0012, aanvulling 2026-12-12).
//
// De configuratie per gemeente, alleen te schrijven door de beheerrol (K8):
// - `gemeente_instelling.gemeentecode`: de afzender in een bericht, vier cijfers. Synthetisch: de code uit de testset
//   waar de inwoners van de testgemeente vandaan komen (ADR-0025, aanvulling 2026-12-02).
// - `aanbieder`: de nagebootste aanbieder, met een synthetische AGB-code van acht cijfers.
// - `voorziening_product`: per voorziening de aanbieder, de productcategorie (B-056) en een eigen productcode van
//   hoogstens vijf posities ([Q] in R-031: de landelijke codes pas na antwoord van de servicedesk).
//
// Vier tabellen waaraan alleen wordt toegevoegd; de stand van een bericht wordt afgeleid (ADR-0038, optie 2A):
// - `toewijzing_aanbieder`: de opdracht aan de aanbieder voor één beschikking. ADR-0038 noemt de tabel `toewijzing`;
//   die naam heeft de toewijzing van een melding aan een consulent al (migratie 0008). Het toewijzingsnummer komt uit
//   een reeks van de gemeente, hoogstens negen cijfers (TR332, OP275), en is uniek. De melding staat erbij, zodat de
//   verzender later een taak kan maken zonder de aanvraag te lezen. "Niet via het berichtenverkeer" (OP003) met een
//   reden: dan is er een toewijzing zonder bericht.
// - `uitgaand_bericht`: één bericht voor één toewijzing, met de XML als momentopname (optie 3A). De identificatie komt
//   uit een reeks van de gemeente en is uniek per berichtsoort (TR056); de dagtekening is de dag waarop het bericht
//   is gemaakt, in Nederlandse tijd (TR135: niet in de toekomst). Hoogstens één bericht per toewijzing met de
//   aanleiding `bekendmaking`; een volgend bericht ontstaat alleen door `opnieuw versturen` (R-033).
// - `verzendpoging`: elke poging om een bericht aan te bieden; hoogstens één `aangenomen` per bericht.
// - `retourbericht`: het retourbericht bij één uitgaand bericht, hoogstens één (IV028).
//
// Wie wat mag:
// - De app-rol voegt een toewijzing en een bericht toe en leest alles behalve de XML: die bevat het BSN, de naam en
//   het adres, en alleen de verzender leest haar (optie 3A). De app-rol neemt de nummers uit de twee reeksen.
// - De rol ketenverzender_<gemeente> (optie 4A; het init-script van postgres maakt haar bij een leeg volume) leest de
//   wachtrij, de toewijzing en de aanbieder, en voegt een poging, een retourbericht en een auditregel toe. Geen
//   persoon, melding, verslag, aanvraag of beschikking. De taak bij een retourbericht volgt met haar soort (R-032).
//
// Up weigert als de rol ontbreekt, zoals 0017 en 0027: dan is het volume van vóór deze migratie (`pnpm infra:down`).
// Herhaalbaar en zonder eigen transactie (LES-0014): `if not exists`, de inhoud met `on conflict do nothing`.

const EENHEDEN = `'minuut', 'uur', 'etmaal', 'dagdeel', 'stuks (output)', 'euro', 'stuks (inspanning)'`;
const FREQUENTIES = `'per dag', 'per week', 'per maand', 'totaal'`;

const SCHEMA = [
  `alter table gemeente_instelling add column if not exists gemeentecode text`,
  `alter table gemeente_instelling drop constraint if exists gemeente_instelling_gemeentecode_geldig`,
  `alter table gemeente_instelling add constraint gemeente_instelling_gemeentecode_geldig
    check (gemeentecode is null or gemeentecode ~ '^[0-9]{4}$')`,
  `create table if not exists aanbieder (
    id text primary key,
    naam text not null,
    agb_code text not null,
    constraint aanbieder_id_geldig check (id ~ '^[a-z][a-z0-9-]{0,62}$'),
    constraint aanbieder_naam_gevuld check (char_length(btrim(naam)) > 0),
    constraint aanbieder_agb_code_geldig check (agb_code ~ '^[0-9]{8}$'),
    constraint aanbieder_agb_code_uniek unique (agb_code)
  )`,
  `create table if not exists voorziening_product (
    voorziening text primary key references voorziening (id),
    aanbieder text not null references aanbieder (id),
    categorie text not null,
    code text not null,
    constraint voorziening_product_categorie_geldig check (categorie ~ '^[0-9]{2}$'),
    constraint voorziening_product_code_geldig check (code ~ '^[A-Za-z0-9]{1,5}$')
  )`,
  `create sequence if not exists toewijzingsnummer_reeks as bigint minvalue 1 maxvalue 999999999 no cycle`,
  `create sequence if not exists berichtidentificatie_reeks as bigint minvalue 1 maxvalue 9999999999 no cycle`,
  `create table if not exists toewijzing_aanbieder (
    id text primary key default gen_random_uuid()::text,
    aanvraag text not null references beschikking (aanvraag),
    melding text not null references melding (id),
    toewijzingsnummer integer not null,
    aanbieder text not null references aanbieder (id),
    categorie text not null,
    code text not null,
    toegewezen_op timestamptz not null,
    ingangsdatum date not null,
    einddatum date not null,
    omvang_volume integer not null,
    omvang_eenheid text not null,
    omvang_frequentie text not null,
    niet_via_berichtenverkeer boolean not null default false,
    reden_niet_via_berichtenverkeer text,
    constraint toewijzing_aanbieder_een_per_beschikking unique (aanvraag),
    constraint toewijzing_aanbieder_nummer_uniek unique (toewijzingsnummer),
    constraint toewijzing_aanbieder_nummer_geldig check (toewijzingsnummer between 1 and 999999999),
    constraint toewijzing_aanbieder_categorie_geldig check (categorie ~ '^[0-9]{2}$'),
    constraint toewijzing_aanbieder_code_geldig check (code ~ '^[A-Za-z0-9]{1,5}$'),
    constraint toewijzing_aanbieder_einde_na_ingang check (einddatum >= ingangsdatum),
    constraint toewijzing_aanbieder_volume_geldig check (omvang_volume between 1 and 99999999),
    constraint toewijzing_aanbieder_eenheid_geldig check (omvang_eenheid in (${EENHEDEN})),
    constraint toewijzing_aanbieder_frequentie_geldig check (omvang_frequentie in (${FREQUENTIES})),
    constraint toewijzing_aanbieder_reden_bij_niet_via_berichtenverkeer check (
      (niet_via_berichtenverkeer and reden_niet_via_berichtenverkeer is not null
        and char_length(btrim(reden_niet_via_berichtenverkeer)) > 0)
      or (not niet_via_berichtenverkeer and reden_niet_via_berichtenverkeer is null))
  )`,
  `create table if not exists uitgaand_bericht (
    id text primary key default gen_random_uuid()::text,
    toewijzing text not null references toewijzing_aanbieder (id),
    soort text not null,
    identificatie text not null,
    dagtekening date not null,
    aanleiding text not null,
    inhoud text not null,
    gemaakt_op timestamptz not null,
    constraint uitgaand_bericht_soort_geldig check (soort in ('WMO301')),
    constraint uitgaand_bericht_identificatie_geldig check (identificatie ~ '^[A-Za-z0-9-]{1,12}$'),
    constraint uitgaand_bericht_identificatie_uniek unique (soort, identificatie),
    constraint uitgaand_bericht_aanleiding_geldig check (aanleiding in ('bekendmaking', 'opnieuw versturen')),
    constraint uitgaand_bericht_dagtekening_is_dag_van_maken
      check (dagtekening = (gemaakt_op at time zone 'Europe/Amsterdam')::date),
    constraint uitgaand_bericht_inhoud_begrensd check (octet_length(inhoud) between 1 and 1000000)
  )`,
  `create unique index if not exists uitgaand_bericht_een_bij_bekendmaking
    on uitgaand_bericht (toewijzing) where aanleiding = 'bekendmaking'`,
  `create index if not exists uitgaand_bericht_toewijzing on uitgaand_bericht (toewijzing, gemaakt_op)`,
  `create table if not exists verzendpoging (
    bericht text not null references uitgaand_bericht (id),
    volgnummer integer not null,
    tijdstip timestamptz not null,
    uitkomst text not null,
    constraint verzendpoging_pk primary key (bericht, volgnummer),
    constraint verzendpoging_volgnummer_geldig check (volgnummer >= 1),
    constraint verzendpoging_uitkomst_geldig check (uitkomst in ('aangenomen', 'transportfout'))
  )`,
  `create unique index if not exists verzendpoging_een_aangenomen
    on verzendpoging (bericht) where uitkomst = 'aangenomen'`,
  `create table if not exists retourbericht (
    bericht text primary key references uitgaand_bericht (id),
    uitkomst text not null,
    retourcodes text[] not null default '{}',
    identificatie_retour text not null,
    dagtekening_retour date not null,
    ontvangen_op timestamptz not null,
    constraint retourbericht_uitkomst_geldig check (uitkomst in ('goedgekeurd', 'afgekeurd')),
    constraint retourbericht_codes_bij_uitkomst check (uitkomst = 'afgekeurd' or cardinality(retourcodes) = 0),
    constraint retourbericht_identificatie_geldig check (char_length(identificatie_retour) between 1 and 12)
  )`,
];

/**
 * De synthetische configuratie van de twee testgemeenten (K8). Geen echte aanbieder of productcode. [A] De AGB-codes
 * 00000001 en 00000002 zijn verzonnen; dat ze niet zijn uitgegeven, is niet nagegaan in het AGB-register.
 */
const INHOUD = sql`
  DO $$
  DECLARE
    gemeente text := substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    IF gemeente = 'vlietdorp' THEN
      UPDATE gemeente_instelling SET gemeentecode = '0518' WHERE gemeentecode IS NULL;
      INSERT INTO aanbieder (id, naam, agb_code) VALUES ('aanbieder-vlietdorp', 'Aanbieder Vlietdorp (synthetisch)', '00000001')
      ON CONFLICT DO NOTHING;
      INSERT INTO voorziening_product (voorziening, aanbieder, categorie, code)
      SELECT v.id, 'aanbieder-vlietdorp', p.categorie, p.code
      FROM (VALUES ('hulp-bij-het-huishouden', '01', 'VH01'), ('begeleiding', '02', 'VB01')) AS p (voorziening, categorie, code)
      JOIN voorziening v ON v.id = p.voorziening
      ON CONFLICT DO NOTHING;
    ELSIF gemeente = 'heuvelstad' THEN
      UPDATE gemeente_instelling SET gemeentecode = '0363' WHERE gemeentecode IS NULL;
      INSERT INTO aanbieder (id, naam, agb_code) VALUES ('aanbieder-heuvelstad', 'Aanbieder Heuvelstad (synthetisch)', '00000002')
      ON CONFLICT DO NOTHING;
      INSERT INTO voorziening_product (voorziening, aanbieder, categorie, code)
      SELECT v.id, 'aanbieder-heuvelstad', p.categorie, p.code
      FROM (VALUES ('hulp-bij-het-huishouden', '01', 'HH01'), ('begeleiding', '02', 'HB01')) AS p (voorziening, categorie, code)
      JOIN voorziening v ON v.id = p.voorziening
      ON CONFLICT DO NOTHING;
    END IF;
  END
  $$`;

const grants = sql`
  DO $$
  DECLARE
    gemeente text := substring(current_database() from '^gemeente_(.+)$');
    app text := 'app_' || gemeente;
    verzender text := 'ketenverzender_' || gemeente;
  BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = verzender) THEN
      RAISE EXCEPTION 'rol % ontbreekt: het init-script van postgres maakt hem bij een leeg volume (pnpm infra:down)',
        verzender;
    END IF;
    EXECUTE format('GRANT SELECT ON aanbieder, voorziening_product, verzendpoging, retourbericht TO %I', app);
    EXECUTE format('GRANT SELECT, INSERT ON toewijzing_aanbieder TO %I', app);
    EXECUTE format('GRANT INSERT ON uitgaand_bericht TO %I', app);
    EXECUTE format('GRANT SELECT (id, toewijzing, soort, identificatie, dagtekening, aanleiding, gemaakt_op)
      ON uitgaand_bericht TO %I', app);
    EXECUTE format('GRANT USAGE ON SEQUENCE toewijzingsnummer_reeks, berichtidentificatie_reeks TO %I', app);

    EXECUTE format('GRANT SELECT ON uitgaand_bericht, toewijzing_aanbieder, aanbieder TO %I', verzender);
    EXECUTE format('GRANT SELECT, INSERT ON verzendpoging, retourbericht TO %I', verzender);
    EXECUTE format('GRANT INSERT ON audit TO %I', verzender);
    EXECUTE format('GRANT USAGE ON SEQUENCE audit_id_seq TO %I', verzender);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of SCHEMA) await sql.raw(opdracht).execute(db);
  await INHOUD.execute(db);
  await grants.execute(db);
}

// De tabellen en reeksen weg, in omgekeerde volgorde; mag twee keer. De rechten van de verzender op `audit` gaan mee
// weg; de rol zelf blijft (het init-script maakte haar).
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    DO $$
    DECLARE
      verzender text := 'ketenverzender_' || substring(current_database() from '^gemeente_(.+)$');
    BEGIN
      IF EXISTS (SELECT FROM pg_roles WHERE rolname = verzender) THEN
        EXECUTE format('REVOKE ALL ON audit FROM %I', verzender);
        EXECUTE format('REVOKE ALL ON SEQUENCE audit_id_seq FROM %I', verzender);
      END IF;
    END
    $$`.execute(db);
  for (const tabel of [
    'retourbericht',
    'verzendpoging',
    'uitgaand_bericht',
    'toewijzing_aanbieder',
    'voorziening_product',
    'aanbieder',
  ]) {
    await db.schema.dropTable(tabel).ifExists().execute();
  }
  await sql`drop sequence if exists berichtidentificatie_reeks`.execute(db);
  await sql`drop sequence if exists toewijzingsnummer_reeks`.execute(db);
  await sql`alter table gemeente_instelling drop constraint if exists gemeente_instelling_gemeentecode_geldig`.execute(
    db,
  );
  await sql`alter table gemeente_instelling drop column if exists gemeentecode`.execute(db);
}
