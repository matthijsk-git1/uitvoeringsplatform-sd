import { type Kysely, sql } from 'kysely';

// Het oordeel van de teamleider over een zaak op de vernietigingslijst, de verklaring van vernietiging en wat er in
// de objectopslag nog weg moet (R-035 en R-036; ADR-0041, optie 1A, 3A en 4A; ADR-0012).
//
// Drie tabellen. De lijst zelf is er niet: ze wordt afgeleid (ADR-0029).
// - `vernietigingsoordeel`: akkoord of uitzondering, door wie en wanneer, met de laatste wijziging van de zaak op dat
//   moment. Een akkoord geldt alleen zolang die laatste wijziging dezelfde is; "het akkoord vervalt" is dus een
//   vergelijking en geen handeling. Een uitzondering heeft een reden en een einddatum. Alleen toevoegen; het laatste
//   oordeel telt (het hoogste volgnummer).
// - `vernietigingsverklaring`: één per vernietigde zaak, met de categorie, de termijn en de grondslag zoals ze golden
//   (B-038 art. 4.2). Alleen toevoegen; het tijdstip "objecten verwijderd" mag de vernietiger daarna één keer zetten
//   (optie 4A): pas dan is de verklaring compleet.
// - `te_vernietigen_object`: per document van een vernietigde zaak de objectsleutel, tot het object met alle versies
//   weg is. Een rij die blijft staan, is werk voor de volgende run.
//
// Geen van de drie verwijst met een vreemde sleutel naar `melding` of `medewerker`: het oordeel en de verklaring
// blijven staan als de zaak weg is, en een herstel bewaart ze naast gegevens uit een oudere back-up (optie 5A). Geen
// naam, geen BSN, geen adres en geen tekst uit de zaak; wel het ID van de zaak en van de medewerker. [Q] De reden van
// een uitzondering is vrije tekst en overleeft de zaak (ADR-0041, optie 1A; privacy officer).
//
// Wie wat mag:
// - De app-rol voegt een oordeel toe en leest de oordelen (de lijst en de controle, R-035). Niets op de verklaring en
//   op `te_vernietigen_object`.
// - De rol vernietiger_<gemeente> (optie 3A; het init-script van postgres maakt haar bij een leeg volume) leest de
//   oordelen en de categorieën, voegt een verklaring, een rij per object en een auditregel toe, zet het tijdstip
//   "objecten verwijderd" en schrapt de rij van een object dat weg is. Niets lezen, veranderen of verwijderen op
//   `audit`. Het recht om de rijen van een zaak te lezen en te verwijderen volgt met het commando zelf (stap C4), met
//   een test per tabel.
// - De kennisgever, teambeheer en de ketenverzender krijgen niets.
//
// Up weigert als de rol ontbreekt, zoals 0017, 0027 en 0032: dan is het volume van vóór deze migratie
// (`pnpm infra:down`). Herhaalbaar en zonder eigen transactie, en geen wijziging aan `audit` (LES-0014).

const SCHEMA = [
  `create table if not exists vernietigingsoordeel (
    volgnummer bigserial primary key,
    zaak text not null,
    oordeel text not null,
    reden text,
    einddatum date,
    door text not null,
    tijdstip timestamptz not null,
    laatste_wijziging date not null,
    constraint vernietigingsoordeel_zaak_gevuld check (char_length(btrim(zaak)) > 0),
    constraint vernietigingsoordeel_oordeel_geldig check (oordeel in ('akkoord', 'uitzondering')),
    constraint vernietigingsoordeel_door_gevuld check (char_length(btrim(door)) > 0),
    constraint vernietigingsoordeel_uitzondering_met_reden_en_einddatum check (
      (oordeel = 'uitzondering' and reden is not null and einddatum is not null
        and char_length(btrim(reden)) > 0 and char_length(reden) <= 500
        and einddatum > (tijdstip at time zone 'Europe/Amsterdam')::date)
      or (oordeel = 'akkoord' and reden is null and einddatum is null)),
    constraint vernietigingsoordeel_wijziging_niet_na_oordeel
      check (laatste_wijziging <= (tijdstip at time zone 'Europe/Amsterdam')::date)
  )`,
  `create index if not exists vernietigingsoordeel_zaak on vernietigingsoordeel (zaak, volgnummer)`,
  `create table if not exists vernietigingsverklaring (
    zaak text primary key,
    categorie text not null,
    omschrijving text not null,
    bewaartermijn_jaren integer not null,
    grondslag text not null,
    laatste_wijziging date not null,
    vroegste_dag date not null,
    aanleiding text not null,
    akkoord_door text not null,
    akkoord_op timestamptz not null,
    vernietigd_op timestamptz not null,
    systeem text not null,
    versie text not null,
    wijze text not null,
    aantal_documenten integer not null,
    objecten_verwijderd_op timestamptz,
    constraint vernietigingsverklaring_zaak_gevuld check (char_length(btrim(zaak)) > 0),
    constraint vernietigingsverklaring_categorie_gevuld check (char_length(btrim(categorie)) > 0),
    constraint vernietigingsverklaring_omschrijving_gevuld check (char_length(btrim(omschrijving)) > 0),
    constraint vernietigingsverklaring_termijn_geldig check (bewaartermijn_jaren between 1 and 200),
    constraint vernietigingsverklaring_grondslag_gevuld check (char_length(btrim(grondslag)) > 0),
    constraint vernietigingsverklaring_aanleiding_geldig check (aanleiding in ('termijn verstreken')),
    constraint vernietigingsverklaring_akkoord_door_gevuld check (char_length(btrim(akkoord_door)) > 0),
    constraint vernietigingsverklaring_systeem_gevuld check (char_length(btrim(systeem)) > 0),
    constraint vernietigingsverklaring_versie_gevuld check (char_length(btrim(versie)) > 0),
    constraint vernietigingsverklaring_wijze_gevuld check (char_length(btrim(wijze)) > 0),
    constraint vernietigingsverklaring_aantal_geldig check (aantal_documenten >= 0),
    constraint vernietigingsverklaring_dag_na_wijziging check (vroegste_dag > laatste_wijziging),
    constraint vernietigingsverklaring_na_de_vroegste_dag
      check ((vernietigd_op at time zone 'Europe/Amsterdam')::date > vroegste_dag),
    constraint vernietigingsverklaring_akkoord_voor_vernietigen check (akkoord_op <= vernietigd_op),
    constraint vernietigingsverklaring_objecten_na_vernietigen
      check (objecten_verwijderd_op is null or objecten_verwijderd_op >= vernietigd_op)
  )`,
  `create table if not exists te_vernietigen_object (
    zaak text not null references vernietigingsverklaring (zaak),
    objectsleutel text not null,
    constraint te_vernietigen_object_pk primary key (zaak, objectsleutel),
    constraint te_vernietigen_object_sleutel_gevuld check (char_length(btrim(objectsleutel)) > 0)
  )`,
  // "Objecten verwijderd" wordt één keer gezet en verandert daarna niet; de rest van de verklaring nooit. De
  // kolomgrant houdt de vernietiger bij de ene kolom, de trigger geldt ook voor de eigenaar.
  `create or replace function vernietigingsverklaring_alleen_objecten_verwijderd() returns trigger
    language plpgsql as $$
    begin
      if old.objecten_verwijderd_op is not null
        or (to_jsonb(new) - 'objecten_verwijderd_op') is distinct from (to_jsonb(old) - 'objecten_verwijderd_op') then
        raise exception 'een verklaring van vernietiging verandert niet (R-036)'
          using errcode = 'check_violation', constraint = 'vernietigingsverklaring_verandert_niet';
      end if;
      return new;
    end
    $$`,
  `drop trigger if exists vernietigingsverklaring_verandert_niet on vernietigingsverklaring`,
  `create trigger vernietigingsverklaring_verandert_niet before update on vernietigingsverklaring
    for each row execute function vernietigingsverklaring_alleen_objecten_verwijderd()`,
];

const grants = sql`
  DO $$
  DECLARE
    gemeente text := substring(current_database() from '^gemeente_(.+)$');
    app text := 'app_' || gemeente;
    vernietiger text := 'vernietiger_' || gemeente;
  BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = vernietiger) THEN
      RAISE EXCEPTION 'rol % ontbreekt: het init-script van postgres maakt hem bij een leeg volume (pnpm infra:down)',
        vernietiger;
    END IF;
    EXECUTE format('GRANT SELECT, INSERT ON vernietigingsoordeel TO %I', app);
    EXECUTE format('GRANT USAGE ON SEQUENCE vernietigingsoordeel_volgnummer_seq TO %I', app);

    EXECUTE format('GRANT SELECT ON vernietigingsoordeel, bewaarcategorie TO %I', vernietiger);
    EXECUTE format('GRANT SELECT, INSERT ON vernietigingsverklaring TO %I', vernietiger);
    EXECUTE format('GRANT UPDATE (objecten_verwijderd_op) ON vernietigingsverklaring TO %I', vernietiger);
    EXECUTE format('GRANT SELECT, INSERT, DELETE ON te_vernietigen_object TO %I', vernietiger);
    EXECUTE format('GRANT INSERT ON audit TO %I', vernietiger);
    EXECUTE format('GRANT USAGE ON SEQUENCE audit_id_seq TO %I', vernietiger);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of SCHEMA) await sql.raw(opdracht).execute(db);
  await grants.execute(db);
}

// De tabellen weg, in omgekeerde volgorde; mag twee keer. De rechten van de vernietiger op `audit` en op
// `bewaarcategorie` gaan mee weg; de rol zelf blijft (het init-script maakte haar).
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    DO $$
    DECLARE
      vernietiger text := 'vernietiger_' || substring(current_database() from '^gemeente_(.+)$');
    BEGIN
      IF EXISTS (SELECT FROM pg_roles WHERE rolname = vernietiger) THEN
        EXECUTE format('REVOKE ALL ON audit, bewaarcategorie FROM %I', vernietiger);
        EXECUTE format('REVOKE ALL ON SEQUENCE audit_id_seq FROM %I', vernietiger);
      END IF;
    END
    $$`.execute(db);
  for (const tabel of ['te_vernietigen_object', 'vernietigingsverklaring', 'vernietigingsoordeel']) {
    await db.schema.dropTable(tabel).ifExists().execute();
  }
  await sql`drop function if exists vernietigingsverklaring_alleen_objecten_verwijderd()`.execute(db);
}
