import { type Kysely, sql } from 'kysely';

// De vorm van het team-ID (#264; spoor 4, stap 2 van docs/ontwerp/plan-achterstand-in-sporen.md; besluit B4 van
// Matthijs, 2026-12-03). Een team-ID staat in het pad van `POST /teams/:team/overdragen`, en de API leest daar alleen
// letters, cijfers en streepjes, hoogstens 64 (`leesMeldingId` in `werkvoorraad.controller.ts`). Een team met een
// ander ID was daardoor niet over te dragen (400). Nu dwingt de database die vorm af, met een check op `team.id`.
//
// Staan er al teams met een ander ID, dan weigert up, zonder de ID's te noemen, zoals 0022 ([F] akkoord van Matthijs
// op 2026-12-04, PR #339). Hernoemen kan niet: het ID staat ook in de audit (`overdragen geweigerd` op het team), en
// die is append-only. Zulke teams komen alleen uit de testgegevens van de specificaties van vóór deze migratie
// ("Team Noord-..."), in een lokale database. Lokaal: gooi de database weg met pnpm infra:down. Een herstel uit een
// back-up met zo'n team verandert dan niets en meldt waarom.
//
// De check gaat eerst weg en komt dan opnieuw, zoals 0019 en 0022: zo slaagt up ook op een database die net uit een
// back-up van na deze migratie is teruggezet (LES-0014). Geen eigen transactie.

const GEEN_OUDE_RIJEN = sql`
  DO $$
  DECLARE
    aantal bigint;
  BEGIN
    SELECT count(*) INTO aantal FROM team WHERE id !~ '^[A-Za-z0-9-]{1,64}$';
    IF aantal > 0 THEN
      RAISE EXCEPTION 'team: % team(s) met een ID dat niet alleen uit letters, cijfers en streepjes bestaat (hoogstens '
        '64), van vóór migratie 0023. Lokaal: gooi de database weg met pnpm infra:down. Een herstel: kies een back-up '
        'van daarna', aantal;
    END IF;
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await GEEN_OUDE_RIJEN.execute(db);
  await sql`alter table team drop constraint if exists team_id_vorm`.execute(db);
  await db.schema
    .alterTable('team')
    .addCheckConstraint('team_id_vorm', sql`id ~ '^[A-Za-z0-9-]{1,64}$'`)
    .execute();
}

// Terug naar 0022: de check gaat weg; geen rij verandert.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await sql`alter table team drop constraint if exists team_id_vorm`.execute(db);
}
