import { type Kysely, sql } from 'kysely';

// De elfproef op `persoon.bsn`, als tweede slot naast `parseBsn` (stap B5 van docs/ontwerp/plan-testgegevens-brp-v.md;
// ADR-0025, aanvulling 2026-12-02). Dezelfde formule als `haaltElfproef` in `personen/domain/koppelen.ts` (B-034):
// 9*s0 + 8*s1 + ... + 2*s7 - 1*s8 is deelbaar door 11. `migratie-0022.integratie.test.ts` houdt de twee gelijk.
//
// De functie gebruikt alleen wat in pg_catalog staat: een herstel zet de back-up terug met een lege search_path.
// De body staat als tekst (niet als BEGIN ATOMIC), zodat hij na een back-up en herstel letterlijk gelijk is.
//
// Staan er al rijen met een BSN dat de elfproef niet haalt (van vóór stap B3), dan weigert up, zonder de nummers te
// noemen: dat zijn verzonnen nummers uit een lokale database of een back-up van toen. Besluit van de eigenaar
// (Matthijs, 2026-12-02): niet alleen nieuwe rijen toetsen, maar weigeren. Een herstel uit zo'n back-up verandert dan
// niets en meldt waarom.
//
// De check toetst alleen negen cijfers; iets anders weigert `persoon_bsn_negen_cijfers` al, en zo noemt de fout de
// check die over de fout gaat.
//
// De check gaat eerst weg en komt dan opnieuw, zoals 0019: zo slaagt up ook op een database die net uit een back-up
// van na deze migratie is teruggezet (LES-0014).

const FUNCTIE = sql`
  create or replace function bsn_haalt_elfproef(bsn text) returns boolean
  language sql immutable strict parallel safe
  as $$
    select case
      when bsn !~ '^[0-9]{9}$' then false
      else (
        select sum(substr(bsn, i, 1)::integer * case when i = 9 then -1 else 10 - i end)
          from generate_series(1, 9) as i
      ) % 11 = 0
    end
  $$`;

const GEEN_OUDE_RIJEN = sql`
  DO $$
  DECLARE
    aantal bigint;
  BEGIN
    SELECT count(*) INTO aantal FROM persoon WHERE bsn IS NOT NULL AND NOT bsn_haalt_elfproef(bsn);
    IF aantal > 0 THEN
      RAISE EXCEPTION 'persoon: % rij(en) met een BSN dat de elfproef niet haalt, van vóór stap B3 van het plan met '
        'testgegevens. Lokaal: gooi de database weg met pnpm infra:down. Een herstel: kies een back-up van daarna',
        aantal;
    END IF;
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await FUNCTIE.execute(db);
  await GEEN_OUDE_RIJEN.execute(db);
  await sql`alter table persoon drop constraint if exists persoon_bsn_elfproef`.execute(db);
  await db.schema
    .alterTable('persoon')
    .addCheckConstraint('persoon_bsn_elfproef', sql`bsn !~ '^[0-9]{9}$' or bsn_haalt_elfproef(bsn)`)
    .execute();
}

// Terug naar 0021: de check en de functie gaan weg; geen rij verandert.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await sql`alter table persoon drop constraint if exists persoon_bsn_elfproef`.execute(db);
  await sql`drop function if exists bsn_haalt_elfproef(text)`.execute(db);
}
