import { type Kysely, sql } from 'kysely';

// Een bericht bij elke verstrekte versie van het verslag (R-014, R-017, R-021; ADR-0031 en ADR-0028, aanvullingen
// 2026-12-06; `docs/ontwerp/voorstel-bericht-bij-het-verslag.md`, akkoord Matthijs 2026-12-06). Verstrekken is
// elektronisch verzenden (B-007 art. 2:8, 2:19 onder b); daarop volgt de kennisgeving (art. 2:10 lid 1).
// - Een nieuwe soort `verslag` in `bericht_soort_geldig`.
// - Twee kolommen `verslag` en `versie`, met een foreign key naar `verslagversie`: het bericht verwijst naar een versie
//   die echt bestaat. Het bericht kopieert geen onderwerpen.
// - Een check `bericht_verslag_bij_soort`: bij `verslag` zijn verslag, versie en melding gevuld; bij een andere soort
//   zijn verslag en versie leeg. `bericht_datums_bij_soort` (0024) blijft gelden: een verslag heeft geen datums.
// - Een unieke index op (verslag, versie) voor deze soort: hoogstens één bericht per versie.
// - De rol kennisgever_<gemeente> leest daarnaast `versie` (de mail verschilt tussen versie 1 en een latere versie);
//   niet `verslag`, `inhoud` of `melding` (dreigingsmodel KG2). De app-rol heeft al SELECT en INSERT op de hele tabel
//   (0016), dus ook op de nieuwe kolommen.
//
// Geen nieuwe berichten: verslagen die al verstrekt zijn, krijgen geen bericht achteraf (vraag 1 van het voorstel,
// optie a). Wel vult up de verwijzing van een bericht `verslag` dat er al is maar zijn kolommen kwijt is (na down en
// weer up): uit de momentopname in `inhoud`, zoals 0024 de datums vult. Ontbreekt de verwijzing ook daar, dan weigert
// de check.
//
// Herhaalbaar, zoals 0019, 0022, 0023 en 0024: `if not exists`, elke check, de foreign key en de index eerst weg en dan
// opnieuw. Zo slaagt up ook op een database die net uit een back-up is teruggezet, van vóór of van na deze migratie
// (LES-0014). Een bericht `voorkeur opnieuw instellen` dat het herstel daarna maakt (KG9), heeft geen verslag en past
// in de check. Geen eigen transactie.

const VUL = sql`
  update bericht
  set verslag = coalesce(verslag, inhoud ->> 'verslag'),
      versie = coalesce(versie, (inhoud ->> 'versie')::integer)
  where soort = 'verslag' and (verslag is null or versie is null)`;

const SOORTEN = sql`soort in ('ontvangstbevestiging', 'voorkeur opnieuw instellen', 'verslag')`;

const VERSLAG_BIJ_SOORT = sql`(soort = 'verslag' and verslag is not null and versie is not null and melding is not null)
  or (soort <> 'verslag' and verslag is null and versie is null)`;

const grants = sql`
  DO $$
  DECLARE
    kennisgever text := 'kennisgever_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('GRANT SELECT (versie) ON bericht TO %I', kennisgever);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await sql`alter table bericht add column if not exists verslag text`.execute(db);
  await sql`alter table bericht add column if not exists versie integer`.execute(db);

  await sql`alter table bericht drop constraint if exists bericht_soort_geldig`.execute(db);
  await db.schema.alterTable('bericht').addCheckConstraint('bericht_soort_geldig', SOORTEN).execute();
  // Pas na de nieuwe check op de soort: na down staat er een check zonder `verslag` (not valid), en een bijgewerkte rij
  // valt daar wel onder.
  await VUL.execute(db);

  await sql`alter table bericht drop constraint if exists bericht_verslag_bij_soort`.execute(db);
  await db.schema.alterTable('bericht').addCheckConstraint('bericht_verslag_bij_soort', VERSLAG_BIJ_SOORT).execute();

  await sql`alter table bericht drop constraint if exists bericht_versie_fk`.execute(db);
  await db.schema
    .alterTable('bericht')
    .addForeignKeyConstraint('bericht_versie_fk', ['verslag', 'versie'], 'verslagversie', ['verslag', 'versie'])
    .execute();

  await sql`drop index if exists bericht_een_per_versie`.execute(db);
  await db.schema
    .createIndex('bericht_een_per_versie')
    .on('bericht')
    .columns(['verslag', 'versie'])
    .unique()
    .where(sql.ref('soort'), '=', 'verslag')
    .execute();

  await grants.execute(db);
}

// Terug naar 0024. Berichten blijven staan (alleen toevoegen); daarom `not valid` op de check van de soort, zoals 0021.
// De verwijzing naar de versie staat ook in `inhoud`.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    DO $$
    DECLARE
      kennisgever text := 'kennisgever_' || substring(current_database() from '^gemeente_(.+)$');
    BEGIN
      -- Alleen als de kolom er nog is: zo mag down twee keer.
      IF EXISTS (SELECT FROM information_schema.columns
                 WHERE table_schema = current_schema() AND table_name = 'bericht' AND column_name = 'versie') THEN
        EXECUTE format('REVOKE SELECT (versie) ON bericht FROM %I', kennisgever);
      END IF;
    END
    $$`.execute(db);
  await sql`drop index if exists bericht_een_per_versie`.execute(db);
  await sql`alter table bericht drop constraint if exists bericht_versie_fk`.execute(db);
  await sql`alter table bericht drop constraint if exists bericht_verslag_bij_soort`.execute(db);
  await sql`alter table bericht drop column if exists versie`.execute(db);
  await sql`alter table bericht drop column if exists verslag`.execute(db);
  await sql`alter table bericht drop constraint if exists bericht_soort_geldig`.execute(db);
  await sql`alter table bericht add constraint bericht_soort_geldig
    check (soort in ('ontvangstbevestiging', 'voorkeur opnieuw instellen')) not valid`.execute(db);
}
