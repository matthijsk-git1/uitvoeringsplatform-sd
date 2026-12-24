import { type Kysely, sql } from 'kysely';

// De taak `retourbericht` (R-032; ADR-0038, optie 4A en 6A; ADR-0029, aanvulling 2026-12-12): een afkeurend of
// uitgebleven retourbericht wordt een taak bij de melding, voor de consulent aan wie de melding is toegewezen.
//
// - `taak.uitgaand_bericht`: het bericht waar de taak over gaat. `taak.aanleiding`: `afgekeurd` of `uitgebleven`.
//   De retourcodes staan bij het retourbericht, niet nog eens bij de taak. Niets van de cliënt (KB-I3).
// - Hoogstens één taak `retourbericht` per uitgaand bericht (een unieke index): twee verzenders, of een verzender die
//   een ronde herhaalt, maken nooit een tweede (GC-163, verwachting 4).
// - De verzender maakt de taak: `INSERT` op `taak`, en lezen van alleen de drie kolommen waarmee hij ziet of de taak
//   er al is. Hij leest geen andere taak-inhoud (persoon, kandidaat), en handelt geen taak af.
//
// Up weigert als de rol van de verzender ontbreekt, zoals 0032. Herhaalbaar en zonder eigen transactie (LES-0014).

const COMPLEET_MET_RETOURBERICHT = `
  (soort = 'mogelijke dubbele persoon' and persoon is not null and kandidaat is not null)
  or soort = 'overdracht'
  or (soort = 'correctieverzoek' and correctieverzoek is not null)
  or (soort = 'retourbericht' and uitgaand_bericht is not null and aanleiding in ('afgekeurd', 'uitgebleven'))`;

const COMPLEET_ZONDER = `
  (soort = 'mogelijke dubbele persoon' and persoon is not null and kandidaat is not null)
  or soort = 'overdracht'
  or (soort = 'correctieverzoek' and correctieverzoek is not null)`;

const SCHEMA = [
  `alter table taak add column if not exists uitgaand_bericht text references uitgaand_bericht (id)`,
  `alter table taak add column if not exists aanleiding text`,
  `alter table taak drop constraint if exists taak_soort_geldig`,
  `alter table taak add constraint taak_soort_geldig
    check (soort in ('mogelijke dubbele persoon', 'overdracht', 'correctieverzoek', 'retourbericht'))`,
  `alter table taak drop constraint if exists taak_compleet_per_soort`,
  `alter table taak add constraint taak_compleet_per_soort check (${COMPLEET_MET_RETOURBERICHT})`,
  `alter table taak drop constraint if exists taak_retourbericht_alleen_bij_soort`,
  `alter table taak add constraint taak_retourbericht_alleen_bij_soort
    check (soort = 'retourbericht' or (uitgaand_bericht is null and aanleiding is null))`,
  `create unique index if not exists taak_een_per_uitgaand_bericht
    on taak (uitgaand_bericht) where uitgaand_bericht is not null`,
];

const grants = sql`
  DO $$
  DECLARE
    verzender text := 'ketenverzender_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = verzender) THEN
      RAISE EXCEPTION 'rol % ontbreekt: het init-script van postgres maakt hem bij een leeg volume (pnpm infra:down)',
        verzender;
    END IF;
    EXECUTE format('GRANT INSERT ON taak TO %I', verzender);
    EXECUTE format('GRANT SELECT (id, soort, uitgaand_bericht) ON taak TO %I', verzender);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of SCHEMA) await sql.raw(opdracht).execute(db);
  await grants.execute(db);
}

// Terug naar de stand van migratie 0018: de taken `retourbericht` weg (met hun afhandeling), de kolommen en de
// rechten van de verzender weg. Mag twee keer.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    DO $$
    DECLARE
      verzender text := 'ketenverzender_' || substring(current_database() from '^gemeente_(.+)$');
    BEGIN
      IF EXISTS (SELECT FROM pg_roles WHERE rolname = verzender) THEN
        EXECUTE format('REVOKE ALL ON taak FROM %I', verzender);
      END IF;
    END
    $$`.execute(db);
  await sql`delete from taakafhandeling where taak in (select id from taak where soort = 'retourbericht')`.execute(db);
  await sql`delete from taak where soort = 'retourbericht'`.execute(db);
  await sql`drop index if exists taak_een_per_uitgaand_bericht`.execute(db);
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of [
    `alter table taak drop constraint if exists taak_retourbericht_alleen_bij_soort`,
    `alter table taak drop constraint if exists taak_compleet_per_soort`,
    `alter table taak drop constraint if exists taak_soort_geldig`,
    `alter table taak add constraint taak_soort_geldig
      check (soort in ('mogelijke dubbele persoon', 'overdracht', 'correctieverzoek'))`,
    `alter table taak add constraint taak_compleet_per_soort check (${COMPLEET_ZONDER})`,
    `alter table taak drop column if exists aanleiding`,
    `alter table taak drop column if exists uitgaand_bericht`,
  ]) {
    await sql.raw(opdracht).execute(db);
  }
}
