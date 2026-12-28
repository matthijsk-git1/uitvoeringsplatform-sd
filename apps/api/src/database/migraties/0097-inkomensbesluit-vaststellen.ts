import { type Kysely, sql } from 'kysely';

// Een besluit over bijzondere bijstand vaststellen of terugsturen (R-068 in docs/context/inkomen/regels.md; ADR-0047, optie 1A).
//
// - `inkomensbesluit`: het vastgestelde besluit, met de tekst als momentopname. Een volgend besluit noemt het vorige, en dat is altijd precies één
//   nummer lager.
// - `inkomensbesluitkenmerk_reeks`: het kenmerk staat in de brief. Een herstel zet de reeks nooit terug (`REEKSEN_DIE_NIET_TERUG_GAAN`).
// - `inkomensterugsturing`: hoogstens één per aangeboden versie, met de reden. De stand volgt daaruit (ADR-0029).
// - De database bewaakt zelf dat het besluit is wat er is aangeboden, en dat een ander het vaststelt dan wie het voorbereidde (IN-E1 in
//   docs/dreigingsmodel/inkomen.md).
// - Alleen `inkomen_<gemeente>` leest en voegt toe; niemand wijzigt of verwijdert.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const STAPPEN_UP = [
  `create sequence if not exists inkomensbesluitkenmerk_reeks as bigint`,
  `create table if not exists inkomensbesluit (
    aanvraag text not null,
    volgnummer integer not null,
    vorig integer,
    versie integer not null,
    soort text not null,
    bedrag integer,
    kenmerk text not null,
    dagtekening date not null,
    tekst jsonb not null,
    vastgesteld_door text not null,
    vastgesteld_op timestamptz not null,
    programmaversie text not null,
    rol text not null,
    constraint inkomensbesluit_pkey primary key (aanvraag, volgnummer),
    constraint inkomensbesluit_kenmerk_uniek unique (kenmerk),
    constraint inkomensbesluit_kenmerk_geldig check (kenmerk ~ '^B-[0-9]{4}-[0-9]{6,}$'),
    constraint inkomensbesluit_reeks_sluit_aan
      check ((volgnummer = 1 and vorig is null) or (volgnummer > 1 and vorig is not null and vorig = volgnummer - 1)),
    constraint inkomensbesluit_na_het_vorige foreign key (aanvraag, vorig) references inkomensbesluit (aanvraag, volgnummer),
    constraint inkomensbesluit_soort_geldig check (volgnummer = 1 and case soort
      when 'toekenning' then bedrag is not null and bedrag > 0
      when 'afwijzing' then bedrag is null
      else false end),
    constraint inkomensbesluit_rol_geldig check (rol = 'inkomensbesluitvormer' and btrim(programmaversie) <> ''),
    constraint inkomensbesluit_is_aangeboden
      foreign key (aanvraag, volgnummer, versie) references inkomensaanbieding (aanvraag, volgnummer, versie)
  )`,
  `create table if not exists inkomensterugsturing (
    aanvraag text not null,
    volgnummer integer not null,
    versie integer not null,
    reden text not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint inkomensterugsturing_pkey primary key (aanvraag, volgnummer, versie),
    constraint inkomensterugsturing_reden_geldig check (btrim(reden) <> '' and length(reden) <= 2000),
    constraint inkomensterugsturing_is_aangeboden
      foreign key (aanvraag, volgnummer, versie) references inkomensaanbieding (aanvraag, volgnummer, versie)
  )`,
  `create or replace function inkomensbesluit_bewaak() returns trigger language plpgsql set search_path = public, pg_temp as $$
   begin
     if not exists (select 1 from inkomensbesluitconcept c
         where c.aanvraag = new.aanvraag and c.volgnummer = new.volgnummer and c.versie = new.versie
           and c.soort = new.soort and c.bedrag is not distinct from new.bedrag) then
       raise exception 'het besluit wijkt af van wat er is aangeboden' using errcode = 'check_violation';
     end if;
     if exists (select 1 from inkomensterugsturing t
         where t.aanvraag = new.aanvraag and t.volgnummer = new.volgnummer and t.versie = new.versie) then
       raise exception 'deze versie is teruggestuurd' using errcode = 'check_violation';
     end if;
     if new.vastgesteld_door in (
         select actor from inkomensbesluitconcept where aanvraag = new.aanvraag and volgnummer = new.volgnummer
         union all select actor from inkomensaanbieding where aanvraag = new.aanvraag and volgnummer = new.volgnummer
         union all select actor from inkomensbeoordeling where aanvraag = new.aanvraag
         union all select actor from inkomensberekening where aanvraag = new.aanvraag
         union all select vastgelegd_door from inkomensfeit where aanvraag = new.aanvraag and herkomst = 'medewerker') then
       raise exception 'wie voorbereidde, stelt niet vast (R-068)' using errcode = 'check_violation';
     end if;
     return new;
   end
   $$`,
  `create or replace trigger inkomensbesluit_bewaak before insert on inkomensbesluit
     for each row execute function inkomensbesluit_bewaak()`,
  `do $$
   declare
     inkomen text := 'inkomen_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select, insert on inkomensbesluit, inkomensterugsturing to %I', inkomen);
     execute format('grant usage on sequence inkomensbesluitkenmerk_reeks to %I', inkomen);
   end
   $$`,
] as const;

// Met de reeks zou ook weggaan welke kenmerken er al in een brief staan.
const STAPPEN_DOWN = [
  `do $$
   begin
     if to_regclass('public.inkomensbesluit') is not null then
       if exists (select 1 from inkomensbesluit) or exists (select 1 from inkomensterugsturing) then
         raise exception 'er is een besluit over bijzondere bijstand vastgesteld of teruggestuurd; de tabellen gaan niet weg (ADR-0047)';
       end if;
     end if;
   end
   $$`,
  `drop table if exists inkomensterugsturing, inkomensbesluit`,
  `drop function if exists inkomensbesluit_bewaak()`,
  `drop sequence if exists inkomensbesluitkenmerk_reeks`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

// Terug kan alleen zolang er geen besluit is.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
}
