import { type Kysely, sql } from 'kysely';

// De check `correctieafhandeling_compleet` van migratie 0013 liet een gat (R-017): bij de uitkomst `niet overgenomen`
// met een uitleg die NULL is, geeft `char_length(btrim(uitleg)) > 0` NULL en geen onwaar, en een check die NULL
// geeft, laat de rij door. De use case eist de uitleg al; de database dwingt haar nu ook af, met `uitleg is not null`.
//
// - Geen andere wijziging: `verwerkt` vraagt een nieuwe versie en geen uitleg, `niet overgenomen` geen nieuwe versie
//   en een uitleg die niet leeg is.
// - Staat er toch een rij zonder uitleg, dan faalt deze migratie met de naam van de check: zo'n rij is een afhandeling
//   zonder de uitleg die de cliënt hoort te krijgen, en vraagt een besluit, geen stille reparatie.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const SCHEMA = [
  `alter table correctieafhandeling drop constraint if exists correctieafhandeling_compleet`,
  `alter table correctieafhandeling add constraint correctieafhandeling_compleet
    check (
      (uitkomst = 'verwerkt' and nieuwe_versie is not null and uitleg is null)
      or (uitkomst = 'niet overgenomen' and nieuwe_versie is null
          and uitleg is not null and char_length(btrim(uitleg)) > 0)
    )`,
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of SCHEMA) await sql.raw(opdracht).execute(db);
}

// Terug naar de check van migratie 0013, met het gat. Mag twee keer.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await sql`alter table correctieafhandeling drop constraint if exists correctieafhandeling_compleet`.execute(db);
  await sql`alter table correctieafhandeling add constraint correctieafhandeling_compleet
    check ((uitkomst = 'verwerkt' and nieuwe_versie is not null and uitleg is null)
      or (uitkomst = 'niet overgenomen' and nieuwe_versie is null and char_length(btrim(uitleg)) > 0))`.execute(db);
}
