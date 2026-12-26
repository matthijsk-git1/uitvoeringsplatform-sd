import { type Kysely, sql } from 'kysely';

// Een derde soort eerste besluit over bijzondere bijstand: de aanvraag niet behandelen, omdat gevraagde stukken uitbleven (R-063 en R-068 in
// docs/context/inkomen/regels.md; B-007 art. 4:5; ADR-0047, aanvulling 2026-12-26).
//
// - `inkomensbesluitconcept.stukken`: welke gevraagde stukken er niet zijn. Er is geen bedrag, geen grond, en er hoeft nog niets te zijn beoordeeld.
// - De database bewaakt zelf dat om die stukken is gevraagd, en dat het besluit valt na de laatste dag om aan te vullen en binnen vier weken daarna
//   (art. 4:5 lid 4). Het besluit van de Raad staat er nooit bij: ontbreekt dat, dan heeft de Raad misschien nog niet beslist (V-I25).
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const conceptsoort = (nietBehandelen: string) => [
  `alter table inkomensbesluitconcept drop constraint if exists inkomensbesluitconcept_soort_geldig`,
  `alter table inkomensbesluitconcept add constraint inkomensbesluitconcept_soort_geldig check (case soort
      when 'toekenning' then bedrag > 0 and bedrag is not null and grond is null and berekening is not null
      when 'afwijzing' then bedrag is null and afwijking_reden is null and grond is not null
        and grond in ('kosten', 'noodzaak', 'omstandigheden', 'te laat', 'draagkracht', 'drempelbedrag')
        and (berekening is not null) = (grond in ('draagkracht', 'drempelbedrag'))
      ${nietBehandelen}
      else false end)`,
];

const besluitsoort = (nietBehandelen: string) => [
  `alter table inkomensbesluit drop constraint if exists inkomensbesluit_soort_geldig`,
  `alter table inkomensbesluit add constraint inkomensbesluit_soort_geldig check (volgnummer = 1 and case soort
      when 'toekenning' then bedrag is not null and bedrag > 0
      when 'afwijzing' then bedrag is null
      ${nietBehandelen}
      else false end)`,
];

const STAPPEN_UP = [
  `alter table inkomensbesluitconcept add column if not exists stukken text[]`,
  `alter table inkomensbesluitconcept alter column beoordeling drop not null`,
  ...conceptsoort(`when 'niet behandelen' then bedrag is null and afwijking_reden is null and grond is null and weigert_om_drempel is null
        and stukken is not null and cardinality(stukken) >= 1 and stukken <@ array['bewijs van inkomen', 'nota van de advocaat']`),
  `alter table inkomensbesluitconcept drop constraint if exists inkomensbesluitconcept_niet_behandelen`,
  `alter table inkomensbesluitconcept add constraint inkomensbesluitconcept_niet_behandelen
     check (soort = 'niet behandelen' or (stukken is null and beoordeling is not null))`,
  ...besluitsoort(`when 'niet behandelen' then bedrag is null`),
  `create or replace function inkomensbesluit_niet_behandelen_bewaak() returns trigger language plpgsql set search_path = public, pg_temp as $$
   begin
     if not exists (select 1 from inkomensbesluitconcept c join inkomensaanvulling a on a.aanvraag = c.aanvraag
         where c.aanvraag = new.aanvraag and c.volgnummer = new.volgnummer and c.versie = new.versie
           and c.stukken <@ a.stukken and new.dagtekening > a.uiterlijk and new.dagtekening <= a.uiterlijk + 28) then
       raise exception 'niet behandelen kan alleen na een vraag om deze stukken, binnen vier weken na de termijn (R-063)'
         using errcode = 'check_violation';
     end if;
     return new;
   end
   $$`,
  `create or replace trigger inkomensbesluit_niet_behandelen before insert on inkomensbesluit
     for each row when (new.soort = 'niet behandelen') execute function inkomensbesluit_niet_behandelen_bewaak()`,
] as const;

const STAPPEN_DOWN = [
  `do $$
   begin
     if exists (select 1 from inkomensbesluitconcept where soort = 'niet behandelen') then
       raise exception 'er is voorgesteld een aanvraag niet te behandelen; dat gaat niet weg (ADR-0047)';
     end if;
   end
   $$`,
  `drop trigger if exists inkomensbesluit_niet_behandelen on inkomensbesluit`,
  `drop function if exists inkomensbesluit_niet_behandelen_bewaak()`,
  ...besluitsoort(''),
  `alter table inkomensbesluitconcept drop constraint if exists inkomensbesluitconcept_niet_behandelen`,
  ...conceptsoort(''),
  `alter table inkomensbesluitconcept alter column beoordeling set not null`,
  `alter table inkomensbesluitconcept drop column if exists stukken`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

// Terug kan alleen zolang niemand dit besluit voorstelde.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
}
