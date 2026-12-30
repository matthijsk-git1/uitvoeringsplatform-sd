import { type Kysely, sql } from 'kysely';

// Tellen of schermen en formulieren van de werkplek gebruikt worden (R-087 in docs/context/wmo-melding/regels.md; ADR-0054; akkoord van Matthijs op 2026-12-30).
//
// - `gemeente_instelling.gebruik_tellen`: standaard uit. De triggers van de inrichting (migratie 0065) leggen vast wie het aan- of uitzet.
// - `gebruiksteller`: per week een aantal. Er is geen kolom voor een medewerker, een team, een zaak of een tijdstip, en de week is altijd een maandag. Zo kan
//   niemand het er later alsnog bij zetten zonder migratie.
// - `app_<gemeente>` telt op en haalt weg wat te oud is. Een teller verandert alleen in aantal.
// - `teambeheer_<gemeente>` leest de tellers en kan ze weggooien, en zet het tellen aan of uit. De andere rollen krijgen niets.
//
// Terug gooit de tellers weg. Herhaalbaar en zonder eigen transactie (LES-0014).

const OPDRACHTEN = [
  `alter table gemeente_instelling add column if not exists gebruik_tellen boolean not null default false`,
  `create table if not exists gebruiksteller (
     week date not null,
     soort text not null,
     onderwerp text not null,
     bij text not null,
     aantal integer not null,
     primary key (week, soort, onderwerp, bij),
     constraint gebruiksteller_week_is_een_maandag check (extract(isodow from week) = 1),
     constraint gebruiksteller_soort_geldig check (soort in ('geopend', 'begonnen', 'opgeslagen', 'gestopt', 'tegengehouden')),
     constraint gebruiksteller_onderwerp_geldig check (char_length(onderwerp) between 1 and 100),
     constraint gebruiksteller_bij_geldig
       check (char_length(bij) <= 100 and (bij <> '') = (soort in ('gestopt', 'tegengehouden'))),
     constraint gebruiksteller_aantal_geldig check (aantal > 0))`,
  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select, insert, delete, update (aantal) on gebruiksteller to %I', 'app_' || gemeente);
     execute format('grant select, delete on gebruiksteller to %I', 'teambeheer_' || gemeente);
     execute format('grant select (gebruik_tellen), update (gebruik_tellen) on gemeente_instelling to %I', 'teambeheer_' || gemeente);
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
  await db.schema.dropTable('gebruiksteller').ifExists().execute();
  await sql`alter table gemeente_instelling drop column if exists gebruik_tellen`.execute(db);
}
