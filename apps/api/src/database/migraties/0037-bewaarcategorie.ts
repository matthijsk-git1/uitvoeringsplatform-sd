import { type Kysely, sql } from 'kysely';

// De bewaarcategorieën van de gemeente (R-034; ADR-0040, optie 1A). Een rij per categorie uit het selectiebesluit
// (B-052): het nummer, de omschrijving, de bewaartermijn in jaren, de grondslag en het resultaat van de zaak waarbij
// ze hoort. De bewaartermijn van een zaak wordt daaruit afgeleid, nooit opgeslagen (ADR-0029).
//
// - Alleen de beheerrol schrijft; de app-rol leest. Geen rechten voor de kennisgever, teambeheer of de
//   ketenverzender. Een nieuw selectiebesluit of een afwijking van een gemeente (B-039 art. 3.9) is een rij.
// - Hoogstens één categorie per resultaat: het systeem kiest niet tussen twee categorieën.
// - Deze migratie vult voor de twee testgemeenten 8.1.1 "Wmo-voorziening verstrekt": vijftien jaar, Wmo 2015
//   art. 5.3.4 (B-001; B-052, procestype 8). Een andere gemeente krijgt geen rij: dan heeft elke zaak "geen
//   categorie" (ST4 in docs/ontwerp/plan-stap-10.md).
// - Geen persoonsgegevens, geen kolom op een bestaande tabel en geen wijziging aan `audit` (LES-0014).
//
// Een check die op een lege tekst toetst, staat op een kolom die `not null` is. Herhaalbaar en zonder eigen
// transactie (LES-0014): `if not exists`, en de inhoud met `on conflict do nothing`.

const INHOUD = sql`
  DO $$
  BEGIN
    IF substring(current_database() from '^gemeente_(.+)$') IN ('vlietdorp', 'heuvelstad') THEN
      INSERT INTO bewaarcategorie (nummer, omschrijving, bewaartermijn_jaren, grondslag, resultaat)
      VALUES ('8.1.1', 'Wmo-voorziening verstrekt', 15, 'Wmo 2015 art. 5.3.4', 'verstrekt')
      ON CONFLICT DO NOTHING;
    END IF;
  END
  $$`;

const grants = sql`
  DO $$
  DECLARE
    rol text := 'app_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    EXECUTE format('GRANT SELECT ON bewaarcategorie TO %I', rol);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    create table if not exists bewaarcategorie (
      nummer text primary key,
      omschrijving text not null,
      bewaartermijn_jaren integer not null,
      grondslag text not null,
      resultaat text not null,
      constraint bewaarcategorie_nummer_geldig check (nummer ~ '^[0-9]{1,3}([.][0-9]{1,3}){0,3}$'),
      constraint bewaarcategorie_omschrijving_gevuld check (char_length(btrim(omschrijving)) > 0),
      constraint bewaarcategorie_termijn_geldig check (bewaartermijn_jaren between 1 and 200),
      constraint bewaarcategorie_grondslag_gevuld check (char_length(btrim(grondslag)) > 0),
      constraint bewaarcategorie_resultaat_geldig check (resultaat in ('verstrekt')),
      constraint bewaarcategorie_een_per_resultaat unique (resultaat)
    )`.execute(db);
  await INHOUD.execute(db);
  await grants.execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('bewaarcategorie').ifExists().execute();
}
