import { type Kysely, sql } from 'kysely';

// Het oordeel van de inkomensteamleider over een gesloten dossier op de vernietigingslijst (R-073 in docs/context/inkomen/regels.md; ADR-0041 en ADR-0050,
// aanvulling 2026-12-27; V-I31).
//
// - `inkomensvernietigingsoordeel`: akkoord, of uitzonderen met een reden en een einddatum. Een eigen tabel naast `vernietigingsoordeel` (0038): de app-rol leest
//   die, en de Wmo en Jeugd mogen niet zien dat er een dossier van Inkomen is.
// - `gesloten_op` is het tijdstip van de sluiting die de teamleider beoordeelde. Is die er niet meer, of kwam er een andere, dan geldt het akkoord niet. Dat is een
//   vergelijking en geen handeling (ADR-0029).
// - `geen_bezwaar`: bij een akkoord ging de teamleider na dat er geen bezwaar of beroep loopt. Zonder dat is er geen akkoord.
// - Geen verwijzende sleutel naar de aanvraag: het oordeel blijft staan als het dossier weg is, zoals bij 0038.
// - Alleen `inkomen_<gemeente>` leest en voegt toe. De rol van het vernietigen krijgt haar rechten met het commando.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const STAPPEN_UP = [
  `create table if not exists inkomensvernietigingsoordeel (
    volgnummer bigint generated always as identity,
    aanvraag text not null,
    oordeel text not null,
    gesloten_op timestamptz not null,
    geen_bezwaar boolean not null,
    reden text,
    einddatum date,
    actor text not null,
    tijdstip timestamptz not null,
    constraint inkomensvernietigingsoordeel_pkey primary key (volgnummer),
    constraint inkomensvernietigingsoordeel_oordeel_geldig check (oordeel in ('akkoord', 'uitzondering')),
    constraint inkomensvernietigingsoordeel_geen_bezwaar_bij_akkoord check (geen_bezwaar = (oordeel = 'akkoord')),
    constraint inkomensvernietigingsoordeel_reden_en_einddatum check (
      case oordeel
        when 'uitzondering' then coalesce(btrim(reden) <> '' and char_length(reden) <= 500
          and einddatum > (tijdstip at time zone 'Europe/Amsterdam')::date, false)
        else reden is null and einddatum is null
      end),
    constraint inkomensvernietigingsoordeel_na_sluiten check (tijdstip > gesloten_op)
  )`,
  `create index if not exists inkomensvernietigingsoordeel_aanvraag on inkomensvernietigingsoordeel (aanvraag, volgnummer)`,
  `do $$
   begin
     execute format('grant select, insert on inkomensvernietigingsoordeel to %I', 'inkomen_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
] as const;

const STAPPEN_DOWN = [
  `do $$
   begin
     if to_regclass('public.inkomensvernietigingsoordeel') is not null then
       if exists (select 1 from inkomensvernietigingsoordeel) then
         raise exception 'er zijn oordelen over vernietigen van dossiers bijzondere bijstand; de tabel gaat niet weg (R-073)';
       end if;
     end if;
   end
   $$`,
  `drop table if exists inkomensvernietigingsoordeel`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

// Een oordeel is bewijs bij het vernietigen: terug kan alleen zolang er geen is.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
}
