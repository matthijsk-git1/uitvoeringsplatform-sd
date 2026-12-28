import { type Kysely, sql } from 'kysely';

// Het besluit na een toekenning: terugvorderen, of daarvan afzien (R-068 en R-070 in docs/context/inkomen/regels.md; ADR-0047, optie 1A en 4A).
//
// - `terugvordering` en `afzien van terugvordering` komen erbij, altijd vanaf nummer 2. Nummer 1 blijft een van de andere drie soorten.
// - `inkomensbesluitconcept.hoogstens`: het meeste dat toen terug te vorderen was. Een terugvordering is nooit hoger, en een volgend besluit trekt het af.
// - De database bewaakt dat het eerste besluit een toekenning is, en dat het vorige is bekendgemaakt. De grens op het totaal bewaakt het domein, achter de
//   lock op de aanvraag (ADR-0047).
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const EERSTE = `when 'toekenning' then bedrag > 0 and bedrag is not null and grond is null and berekening is not null
      when 'afwijzing' then bedrag is null and afwijking_reden is null and grond is not null
        and grond in ('kosten', 'noodzaak', 'omstandigheden', 'te laat', 'draagkracht', 'drempelbedrag')
        and (berekening is not null) = (grond in ('draagkracht', 'drempelbedrag'))
      when 'niet behandelen' then bedrag is null and afwijking_reden is null and grond is null and weigert_om_drempel is null
        and stukken is not null and cardinality(stukken) >= 1 and stukken <@ array['bewijs van inkomen', 'nota van de advocaat']`;

const constraint = (tabel: string, naam: string, eis: string) => [
  `alter table ${tabel} drop constraint if exists ${naam}`,
  `alter table ${tabel} add constraint ${naam} check (${eis})`,
];

const VERVOLG = `('terugvordering', 'afzien van terugvordering')`;

const STAPPEN_UP = [
  `alter table inkomensbesluitconcept add column if not exists hoogstens integer`,
  ...constraint(
    'inkomensbesluitconcept',
    'inkomensbesluitconcept_soort_geldig',
    `case soort ${EERSTE}
      when 'terugvordering' then coalesce(bedrag > 0 and bedrag <= hoogstens, false)
      when 'afzien van terugvordering' then bedrag is null
      else false end`,
  ),
  ...constraint(
    'inkomensbesluitconcept',
    'inkomensbesluitconcept_niet_behandelen',
    `soort = 'niet behandelen' or soort in ${VERVOLG} or (stukken is null and beoordeling is not null)`,
  ),
  ...constraint(
    'inkomensbesluitconcept',
    'inkomensbesluitconcept_vervolg',
    `case when soort in ${VERVOLG} then volgnummer > 1 and coalesce(hoogstens > 0, false) and berekening is not null and beoordeling is null
        and grond is null and stukken is null and weigert_om_drempel is null and afwijking_reden is null
      else volgnummer = 1 and hoogstens is null end`,
  ),
  ...constraint(
    'inkomensbesluit',
    'inkomensbesluit_soort_geldig',
    `case soort
      when 'toekenning' then volgnummer = 1 and bedrag is not null and bedrag > 0
      when 'afwijzing' then volgnummer = 1 and bedrag is null
      when 'niet behandelen' then volgnummer = 1 and bedrag is null
      when 'terugvordering' then volgnummer > 1 and bedrag is not null and bedrag > 0
      when 'afzien van terugvordering' then volgnummer > 1 and bedrag is null
      else false end`,
  ),
  `create or replace function inkomensbesluit_vervolg_bewaak() returns trigger language plpgsql set search_path = public, pg_temp as $$
   begin
     if not exists (select 1 from inkomensbesluit b where b.aanvraag = new.aanvraag and b.volgnummer = 1 and b.soort = 'toekenning')
       or not exists (select 1 from inkomensbekendmaking k where k.aanvraag = new.aanvraag and k.volgnummer = new.vorig) then
       raise exception 'een later besluit komt pas na een toekenning, en als het vorige besluit is bekendgemaakt (R-070)'
         using errcode = 'check_violation';
     end if;
     return new;
   end
   $$`,
  `create or replace trigger inkomensbesluit_vervolg before insert on inkomensbesluit
     for each row when (new.volgnummer > 1) execute function inkomensbesluit_vervolg_bewaak()`,
] as const;

const STAPPEN_DOWN = [
  `do $$
   begin
     if exists (select 1 from inkomensbesluitconcept where soort in ${VERVOLG}) then
       raise exception 'er is een besluit over terugvorderen voorbereid; dat gaat niet weg (ADR-0047)';
     end if;
   end
   $$`,
  `drop trigger if exists inkomensbesluit_vervolg on inkomensbesluit`,
  `drop function if exists inkomensbesluit_vervolg_bewaak()`,
  ...constraint(
    'inkomensbesluit',
    'inkomensbesluit_soort_geldig',
    `volgnummer = 1 and case soort
      when 'toekenning' then bedrag is not null and bedrag > 0
      when 'afwijzing' then bedrag is null
      when 'niet behandelen' then bedrag is null
      else false end`,
  ),
  `alter table inkomensbesluitconcept drop constraint if exists inkomensbesluitconcept_vervolg`,
  ...constraint(
    'inkomensbesluitconcept',
    'inkomensbesluitconcept_niet_behandelen',
    `soort = 'niet behandelen' or (stukken is null and beoordeling is not null)`,
  ),
  ...constraint(
    'inkomensbesluitconcept',
    'inkomensbesluitconcept_soort_geldig',
    `case soort ${EERSTE}
      else false end`,
  ),
  `alter table inkomensbesluitconcept drop column if exists hoogstens`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

// Terug kan alleen zolang niemand zo'n besluit voorbereidde.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
}
