import { type Kysely, sql } from 'kysely';

// De sleutel van een inzending (RG13; ADR-0046): hetzelfde verzoek twee keer is één zaak. Vier tabellen krijgen een kolom
// `inzending`, leeg voor alles van eerder en voor wat zonder sleutel binnenkomt, met een unieke index. Melding en jeugdaanvraag
// gebruiken haar meteen; correctieverzoek en document volgen.
//
// De app-rol leest en voegt aan alle vier al toe. Wijzigen kan zij de sleutel niet: op melding mag zij alleen genoemde kolommen
// wijzigen (migratie 0007), en op de andere drie niets.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const TABELLEN = ['melding', 'jeugdaanvraag', 'correctieverzoek', 'document'] as const;

const OPDRACHTEN = TABELLEN.flatMap((tabel) => [
  `alter table ${tabel} add column if not exists inzending uuid`,
  `create unique index if not exists ${tabel}_inzending on ${tabel} (inzending)`,
]);

// Terug mag altijd: zonder de sleutel is alleen een herhaling niet meer te herkennen. De index gaat met de kolom mee.
const TERUG = TABELLEN.map((tabel) => `alter table ${tabel} drop column if exists inzending`);

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of OPDRACHTEN) await sql.raw(opdracht).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of TERUG) await sql.raw(opdracht).execute(db);
}
