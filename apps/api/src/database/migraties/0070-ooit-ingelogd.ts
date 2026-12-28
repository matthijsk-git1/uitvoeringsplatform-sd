import { type Kysely, sql } from 'kysely';

// Wie van de medewerkers ooit inlogde (R-009 en R-023 in docs/context/wmo-melding/regels.md; ADR-0027 en ADR-0035, aanvulling
// 2026-12-24; AUD-018). Het account-ID in `medewerker` en `teamlid` typt de beheerder over. Zonder deze tabel kreeg een verkeerd ID
// automatisch meldingen die niemand zag.
//
// - Alleen het ID, zonder tijdstip: meer is voor het verdelen en het beheer niet nodig (B-020 art. 5 lid 1 onder c).
// - De app-rol leest (verdelen) en voegt toe (de eerste inlog); `teambeheer` leest. Niemand wijzigt of verwijdert.
// - Geen foreign key: een medewerker zonder naam of team logt ook in, en een nieuwe sleutel naar een bestaande tabel breekt het
//   herstel uit een oudere back-up (LES-0014).
// - De beginstand: wie als medewerker in de audittrail staat, heeft ooit ingelogd. Zo blijft wie al werkte gewoon meldingen
//   krijgen. Wie wel inlogde maar nooit iets opende, komt er bij de volgende inlog bij.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const OPDRACHTEN = [
  `create table if not exists ooit_ingelogd (
     medewerker text primary key,
     constraint ooit_ingelogd_medewerker_geldig check (char_length(medewerker) between 1 and 255))`,
  `insert into ooit_ingelogd (medewerker)
     select distinct actor from audit where actortype = 'medewerker' and char_length(actor) between 1 and 255
     on conflict do nothing`,
  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select, insert on ooit_ingelogd to %I', 'app_' || gemeente);
     execute format('grant select on ooit_ingelogd to %I', 'teambeheer_' || gemeente);
   end
   $$`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of OPDRACHTEN) await sql.raw(opdracht).execute(db);
}

// Terug gaat verloren wie inlogde zonder iets te openen; de rest volgt bij een nieuwe `up` weer uit de audittrail.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('ooit_ingelogd').ifExists().execute();
}
