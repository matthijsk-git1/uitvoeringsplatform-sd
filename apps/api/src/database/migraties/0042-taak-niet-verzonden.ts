import { type Kysely, sql } from 'kysely';

// Een taak `retourbericht` met de aanleiding `niet verzonden` (R-032; ADR-0038, aanvulling 2026-12-20): een bericht
// dat alleen transportfouten geeft, werd eindeloos opnieuw aangeboden zonder dat iemand het merkte. Is het na de
// retourtermijn, gerekend vanaf de dagtekening van het bericht, nog door geen keten aangenomen, dan maakt de
// verzender een taak bij de melding.
//
// - Alleen de check `taak_compleet_per_soort` verandert: de aanleiding mag nu ook `niet verzonden` zijn.
// - Geen nieuwe rechten: de verzender voegt al taken toe (migratie 0034), hoogstens één per bericht (de unieke index
//   `taak_een_per_uitgaand_bericht`).
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const compleet = (aanleidingen: string): string => `
  (soort = 'mogelijke dubbele persoon' and persoon is not null and kandidaat is not null)
  or soort = 'overdracht'
  or (soort = 'correctieverzoek' and correctieverzoek is not null)
  or (soort = 'retourbericht' and uitgaand_bericht is not null and aanleiding in (${aanleidingen}))`;

const zetCheck = (aanleidingen: string, geldigheid = ''): string[] => [
  `alter table taak drop constraint if exists taak_compleet_per_soort`,
  `alter table taak add constraint taak_compleet_per_soort check (${compleet(aanleidingen)}) ${geldigheid}`,
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  for (const opdracht of zetCheck(`'afgekeurd', 'uitgebleven', 'niet verzonden'`)) {
    // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
    await sql.raw(opdracht).execute(db);
  }
}

// Terug naar de check van migratie 0034. Een taak `niet verzonden` die er al is, blijft staan (taken worden niet
// weggegooid); de check geldt daarom alleen voor nieuwe rijen (`not valid`). Mag twee keer.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  for (const opdracht of zetCheck(`'afgekeurd', 'uitgebleven'`, 'not valid')) {
    // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
    await sql.raw(opdracht).execute(db);
  }
}
