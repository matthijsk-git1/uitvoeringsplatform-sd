import { type Kysely, sql } from 'kysely';

// De naam van wie beheert of goedkeurt, uit de inlog (R-023 in docs/context/wmo-melding/regels.md; ADR-0034, aanvulling 2026-12-29; akkoord van Matthijs op
// 2026-12-29). Zo staat bij de laatste wijzigingen een naam, ook van een beheerder die niemand als medewerker toevoegde.
//
// - Een eigen tabel naast `medewerker`: een beheerder heeft een apart account (ADR-0035, BH2). In `medewerker` was dat als teamlid te kiezen, en het krijgt nooit
//   zaken.
// - Alleen het ID en de naam: geen gebruikersnaam, e-mail of tijdstip (B-020 art. 5 lid 1 onder c).
// - Alleen `teambeheer_<gemeente>` leest, voegt toe en wijzigt de naam. De app-rol krijgt niets, en niemand behalve de beheerrol verwijdert.
// - Geen trigger: de use case schrijft de auditregel, zonder de naam. De naam geeft geen toegang en verandert niets aan een team.
// - Geen foreign key naar of van een bestaande tabel: dat breekt het herstel uit een oudere back-up (LES-0014).
//
// Terug gooit de namen weg; elke naam komt terug bij de volgende wijziging van die beheerder. Herhaalbaar en zonder eigen transactie (LES-0014).

const OPDRACHTEN = [
  `create table if not exists beheerdernaam (
     id text primary key,
     weergavenaam text not null,
     constraint beheerdernaam_id_geldig check (char_length(id) between 1 and 255),
     constraint beheerdernaam_weergavenaam_geldig
       check (char_length(btrim(weergavenaam)) >= 1 and char_length(weergavenaam) <= 200))`,
  `do $$
   declare
     teambeheer text := 'teambeheer_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select, insert on beheerdernaam to %I', teambeheer);
     execute format('grant update (weergavenaam) on beheerdernaam to %I', teambeheer);
   end
   $$`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of OPDRACHTEN) await sql.raw(opdracht).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('beheerdernaam').ifExists().execute();
}
