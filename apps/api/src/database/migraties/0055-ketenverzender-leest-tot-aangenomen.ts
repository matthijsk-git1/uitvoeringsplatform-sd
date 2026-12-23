import { type Kysely, sql } from 'kysely';

// De verzender leest het bericht over een kind alleen tot de aanbieder het heeft (R-044 in docs/context/jeugd/regels.md; ADR-0044,
// aanvulling 2026-12-23; #545, punt 2). Migratie 0052 gaf `ketenverzender_<gemeente>` de hele tabel `jeugduitgaandbericht`, dus ook
// `inhoud`: de JW301 met BSN, naam, geboortedatum en adres van het kind, van elk bericht dat er ooit was.
//
// - `jeugdberichtinhoud_te_verzenden`: de inhoud, alleen van een bericht dat nog niet is aangenomen.
// - Van de tabel zelf leest de rol alleen de kolommen zonder inhoud: daarmee hoort ze een retourbericht bij het juiste bericht.
// - De gemeentecode en de aanbieder van een toewijzing: de nagebootste keten zet ze in het retourbericht. Geen persoonsgegevens.
//
// Een eigen view, geen kolom erbij in `jeugdbericht_te_verzenden`: dan zou migratie 0052 niet meer herhaalbaar zijn. Herhaalbaar en
// zonder eigen transactie (LES-0014).

const OPDRACHTEN = [
  `create or replace view jeugdberichtinhoud_te_verzenden with (security_barrier = true) as
    select b.id, b.inhoud
    from jeugduitgaandbericht b
    where not exists (select 1 from jeugdverzendpoging p where p.bericht = b.id and p.uitkomst = 'aangenomen')`,
  `do $$
   declare
     verzender text := 'ketenverzender_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     -- Intrekken op de tabel neemt ook de rechten per kolom weg; daarom eerst intrekken en dan geven.
     execute format('revoke select on jeugduitgaandbericht from %I', verzender);
     execute format('grant select (id, toewijzing, identificatie, dagtekening, aanleiding, gemaakt_op)
       on jeugduitgaandbericht to %I', verzender);
     execute format('grant select on jeugdberichtinhoud_te_verzenden to %I', verzender);
     execute format('grant select (aanbieder) on jeugdaanbiedertoewijzing to %I', verzender);
     execute format('grant select (gemeentecode) on gemeente_instelling to %I', verzender);
   end
   $$`,
] as const;

const TERUG = [
  `do $$
   declare
     verzender text := 'ketenverzender_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select on jeugduitgaandbericht to %I', verzender);
     execute format('revoke select (aanbieder) on jeugdaanbiedertoewijzing from %I', verzender);
     execute format('revoke select (gemeentecode) on gemeente_instelling from %I', verzender);
   end
   $$`,
  `drop view if exists jeugdberichtinhoud_te_verzenden`,
] as const;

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
