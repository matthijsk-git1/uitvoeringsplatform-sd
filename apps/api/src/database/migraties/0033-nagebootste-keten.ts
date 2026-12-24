import { type Kysely, sql } from 'kysely';

// De aanwijzing voor de nagebootste keten (ADR-0038, optie 5A, aanvulling bij stap C4). De keten is in de PoC
// nagebootst, in het proces van de verzender. Zonder aanwijzing neemt ze elk geldig bericht aan en keurt ze het goed.
// Met een rij in deze tabel doet ze bij de berichten van één aanvraag iets anders: afkeuren, niet antwoorden, of een
// transportfout geven. Zo kan een demo of een test elk van de vier antwoorden oproepen zonder testroute.
//
// - De sleutel is de aanvraag: die bestaat al vóór het bekendmaken, dus de aanwijzing kan er staan voordat het
//   bericht ontstaat. Per aanvraag, niet per aanbieder: testgebruikers en aanbieders zijn gedeeld (LES-0011).
// - Alleen de beheerrol schrijft (en mag hier wijzigen: het is een instelling van de nabootsing, geen gegeven van
//   de zaak). De verzender leest. De app-rol krijgt niets: de API weet niet van de nabootsing.
// - Geen persoonsgegevens: een ID van een aanvraag en een woord.
// - Bij een echte aansluiting vervalt de tabel met de nagebootste adapter.
//
// Up weigert als de rol van de verzender ontbreekt, zoals 0032. Herhaalbaar en zonder eigen transactie (LES-0014).

const grants = sql`
  DO $$
  DECLARE
    verzender text := 'ketenverzender_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = verzender) THEN
      RAISE EXCEPTION 'rol % ontbreekt: het init-script van postgres maakt hem bij een leeg volume (pnpm infra:down)',
        verzender;
    END IF;
    EXECUTE format('GRANT SELECT ON nagebootste_keten_aanwijzing TO %I', verzender);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    create table if not exists nagebootste_keten_aanwijzing (
      aanvraag text primary key references aanvraag (id),
      gedrag text not null,
      constraint nagebootste_keten_aanwijzing_gedrag_geldig
        check (gedrag in ('goedkeuren', 'afkeuren', 'geen antwoord', 'transportfout'))
    )`.execute(db);
  await grants.execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('nagebootste_keten_aanwijzing').ifExists().execute();
}
