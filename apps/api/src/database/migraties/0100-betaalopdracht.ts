import { type Kysely, sql } from 'kysely';

// Een toekenning klaarzetten om te betalen, en vrijgeven (R-069 in docs/context/inkomen/regels.md; ADR-0049, ADR-0050). Het begin van het betaaljournaal.
//
// - `betaalopdracht`: hoogstens één per aanvraag, met een willekeurig kenmerk. Ze verwijst naar het besluit zonder verwijzende sleutel: na een herstel kan
//   het besluit weg zijn terwijl de betaling er was. Bij het toevoegen toetst een trigger wel dat het een bekendgemaakte toekenning van dit bedrag is.
// - `betaalrekening`: waar het geld heen gaat. Het hoogste volgnummer telt, en is het nummer dat bij de aanvraag staat. Een nieuw nummer laat een
//   vrijgave vervallen, want een vrijgave hoort bij één rekening.
// - `betaalvrijgave`: hoogstens één per rekening, door een derde persoon. De database toetst dat zelf ook (IN-E1 en V-I11).
// - Alleen `inkomen_<gemeente>` leest en voegt toe; niemand wijzigt of verwijdert. De rol van het betaalproces komt met dat proces.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const STAPPEN_UP = [
  `create table if not exists betaalopdracht (
    kenmerk text primary key,
    aanvraag text not null,
    besluit integer not null,
    bedrag integer not null,
    naam text not null,
    actor text not null,
    klaargezet_op timestamptz not null,
    constraint betaalopdracht_kenmerk_geldig check (kenmerk ~ '^[0-9a-f]{32}$'),
    constraint betaalopdracht_een_per_aanvraag unique (aanvraag),
    constraint betaalopdracht_bedrag_geldig check (bedrag > 0),
    constraint betaalopdracht_naam_geldig check (btrim(naam) <> '')
  )`,
  `create table if not exists betaalrekening (
    kenmerk text not null references betaalopdracht (kenmerk),
    volgnummer integer not null,
    rekeningnummer text not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint betaalrekening_pkey primary key (kenmerk, volgnummer),
    constraint betaalrekening_volgnummer_geldig check (volgnummer >= 1),
    constraint betaalrekening_nummer_geldig check (rekeningnummer ~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{1,30}$')
  )`,
  `create table if not exists betaalvrijgave (
    kenmerk text not null,
    rekening integer not null,
    actor text not null,
    rol text not null,
    tijdstip timestamptz not null,
    constraint betaalvrijgave_pkey primary key (kenmerk, rekening),
    constraint betaalvrijgave_van_rekening foreign key (kenmerk, rekening) references betaalrekening (kenmerk, volgnummer),
    constraint betaalvrijgave_rol_geldig check (rol = 'uitkeringsadministrateur')
  )`,
  `create or replace function betaalopdracht_bewaak() returns trigger language plpgsql set search_path = public, pg_temp as $$
   begin
     if not exists (select 1 from inkomensbesluit b
         join inkomensbekendmaking k on k.aanvraag = b.aanvraag and k.volgnummer = b.volgnummer
         where b.aanvraag = new.aanvraag and b.volgnummer = new.besluit and b.soort = 'toekenning' and b.bedrag = new.bedrag) then
       raise exception 'een betaalopdracht hoort bij een bekendgemaakte toekenning van hetzelfde bedrag' using errcode = 'check_violation';
     end if;
     return new;
   end
   $$`,
  `create or replace trigger betaalopdracht_bewaak before insert on betaalopdracht
     for each row execute function betaalopdracht_bewaak()`,
  `create or replace function betaalrekening_bewaak() returns trigger language plpgsql set search_path = public, pg_temp as $$
   begin
     if new.volgnummer <> 1 + coalesce((select max(r.volgnummer) from betaalrekening r where r.kenmerk = new.kenmerk), 0) then
       raise exception 'een rekening bij een betaalopdracht sluit aan op de vorige' using errcode = 'check_violation';
     end if;
     if new.rekeningnummer is distinct from (select r.rekeningnummer from betaalopdracht o
         join inkomensrekening r on r.aanvraag = o.aanvraag
         where o.kenmerk = new.kenmerk order by r.volgnummer desc limit 1) then
       raise exception 'het rekeningnummer is niet dat van de aanvraag' using errcode = 'check_violation';
     end if;
     return new;
   end
   $$`,
  `create or replace trigger betaalrekening_bewaak before insert on betaalrekening
     for each row execute function betaalrekening_bewaak()`,
  `create or replace function betaalvrijgave_bewaak() returns trigger language plpgsql set search_path = public, pg_temp as $$
   declare
     opdracht betaalopdracht%rowtype;
   begin
     select * into opdracht from betaalopdracht o where o.kenmerk = new.kenmerk;
     if exists (select 1 from betaalrekening r where r.kenmerk = new.kenmerk and r.volgnummer > new.rekening) then
       raise exception 'er is een nieuwer rekeningnummer' using errcode = 'check_violation';
     end if;
     if not exists (select 1 from inkomensbekendmaking k
         where k.aanvraag = opdracht.aanvraag and k.volgnummer = opdracht.besluit) then
       raise exception 'zonder bekendgemaakt besluit is er niets om vrij te geven' using errcode = 'check_violation';
     end if;
     if new.actor in (
         select vastgesteld_door from inkomensbesluit where aanvraag = opdracht.aanvraag and volgnummer = opdracht.besluit
         union all select actor from inkomensbesluitconcept where aanvraag = opdracht.aanvraag and volgnummer = opdracht.besluit
         union all select actor from inkomensaanbieding where aanvraag = opdracht.aanvraag and volgnummer = opdracht.besluit
         union all select actor from inkomensbeoordeling where aanvraag = opdracht.aanvraag
         union all select actor from inkomensberekening where aanvraag = opdracht.aanvraag
         union all select vastgelegd_door from inkomensfeit where aanvraag = opdracht.aanvraag and herkomst = 'medewerker'
         union all select actor from betaalrekening where kenmerk = new.kenmerk and volgnummer > 1) then
       raise exception 'wie voorbereidde of vaststelde, geeft niet vrij (R-069)' using errcode = 'check_violation';
     end if;
     return new;
   end
   $$`,
  `create or replace trigger betaalvrijgave_bewaak before insert on betaalvrijgave
     for each row execute function betaalvrijgave_bewaak()`,
  `do $$
   begin
     execute format('grant select, insert on betaalopdracht, betaalrekening, betaalvrijgave to %I',
       'inkomen_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
] as const;

// Een opdracht kan al betaald zijn: terug kan alleen zolang er geen is.
const STAPPEN_DOWN = [
  `do $$
   begin
     if to_regclass('public.betaalopdracht') is not null then
       if exists (select 1 from betaalopdracht) then
         raise exception 'er is een betaalopdracht klaargezet; het betaaljournaal gaat niet weg (ADR-0049)';
       end if;
     end if;
   end
   $$`,
  `drop table if exists betaalvrijgave, betaalrekening, betaalopdracht`,
  `drop function if exists betaalvrijgave_bewaak(), betaalrekening_bewaak(), betaalopdracht_bewaak()`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
}
