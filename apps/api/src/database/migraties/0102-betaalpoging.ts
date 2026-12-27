import { type Kysely, sql } from 'kysely';

// Een betaalopdracht aanbieden aan het financiële systeem, en wat dat antwoordt (R-069 in docs/context/inkomen/regels.md; ADR-0049). Het vervolg van het
// betaaljournaal uit migratie 0100.
//
// - `betaalpoging`: vastgelegd vóór het aanbieden (optie 2A). Een poging zonder antwoord is dus `onbekend`, ook als het proces halverwege stopte. De
//   eerste hoort bij de vrijgave van het rekeningnummer van nu. Elke volgende vraagt een beslissing van een mens.
// - `betaalantwoord`: wat het financiële systeem zei, op volgorde. Met `poging` als het antwoord direct op het aanbieden kwam, zonder bij navragen.
// - `betaalbeslissing`: iemand van buiten de zaak besluit na `niet bekend` om de opdracht nog een keer aan te bieden, op zijn vroegst een dag later. Dat het
//   een werkdag is, toetst de API: de database kent geen feestdagen.
// - Na de eerste poging ligt het rekeningnummer vast.
// - `inkomen_<gemeente>` leest alles en voegt alleen een beslissing toe. Het toevoegen van een poging en een antwoord komt met de rol van het betaalproces
//   (ADR-0050). Niemand wijzigt of verwijdert.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

/** Het laatste antwoord dat zegt hoe het met de opdracht staat; `niet bekend` zegt dat niet. */
const LAATSTE_STAND = `(select a.soort from betaalantwoord a where a.kenmerk = new.kenmerk and a.soort <> 'niet bekend'
    order by a.volgnummer desc limit 1)`;
/**
 * Een trigger ziet geen rij van een ander die nog niet is vastgelegd. Zonder dit slot kan er een nieuw rekeningnummer komen op het moment dat de opdracht met het
 * oude wordt aangeboden. Wie wacht, leest daarna wat de ander vastlegde.
 */
const WACHT_OP_ELKAAR = `perform pg_advisory_xact_lock(hashtextextended('betaling:' || new.kenmerk, 0));`;
const LAATSTE_POGING = `coalesce((select max(p.nummer) from betaalpoging p where p.kenmerk = new.kenmerk), 0)`;

const STAPPEN_UP = [
  `create table if not exists betaalpoging (
    kenmerk text not null,
    nummer integer not null,
    rekening integer not null,
    tijdstip timestamptz not null,
    constraint betaalpoging_pkey primary key (kenmerk, nummer),
    constraint betaalpoging_vrijgegeven foreign key (kenmerk, rekening) references betaalvrijgave (kenmerk, rekening),
    constraint betaalpoging_nummer_geldig check (nummer >= 1)
  )`,
  `create table if not exists betaalantwoord (
    kenmerk text not null references betaalopdracht (kenmerk),
    volgnummer integer not null,
    poging integer,
    soort text not null,
    reden text,
    ontvangen_op timestamptz not null,
    constraint betaalantwoord_pkey primary key (kenmerk, volgnummer),
    constraint betaalantwoord_van_poging foreign key (kenmerk, poging) references betaalpoging (kenmerk, nummer),
    constraint betaalantwoord_volgnummer_geldig check (volgnummer >= 1),
    constraint betaalantwoord_soort_geldig check (soort in ('aangenomen', 'uitgevoerd', 'geweigerd', 'teruggeboekt', 'niet bekend')),
    constraint betaalantwoord_reden_geldig check (reden is null or (soort = 'geweigerd' and reden in ('rekeningnummer', 'kenmerk bekend', 'anders')))
  )`,
  `create table if not exists betaalbeslissing (
    kenmerk text not null,
    poging integer not null,
    actor text not null,
    rol text not null,
    tijdstip timestamptz not null,
    constraint betaalbeslissing_pkey primary key (kenmerk, poging),
    constraint betaalbeslissing_na_poging foreign key (kenmerk, poging) references betaalpoging (kenmerk, nummer),
    constraint betaalbeslissing_rol_geldig check (rol = 'uitkeringsadministrateur')
  )`,
  // De rol van het betaalproces ziet geen besluit en geen aanvraag, en toch moet de database dit toetsen. Vandaar met de rechten van de eigenaar.
  `create or replace function betaalpoging_bewaak() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
   begin
     ${WACHT_OP_ELKAAR}
     if new.nummer <> 1 + ${LAATSTE_POGING} then
       raise exception 'een poging sluit aan op de vorige' using errcode = 'check_violation';
     end if;
     if new.rekening <> (select max(r.volgnummer) from betaalrekening r where r.kenmerk = new.kenmerk) then
       raise exception 'er is een nieuwer rekeningnummer' using errcode = 'check_violation';
     end if;
     if ${LAATSTE_STAND} is not null then
       raise exception 'het financiële systeem kent deze opdracht al' using errcode = 'check_violation';
     end if;
     if new.nummer > 1 and not exists (
         select 1 from betaalbeslissing b where b.kenmerk = new.kenmerk and b.poging = new.nummer - 1) then
       raise exception 'nog een keer aanbieden vraagt een beslissing van een mens (ADR-0049)' using errcode = 'check_violation';
     end if;
     if not exists (select 1 from betaalopdracht o
         join inkomensbekendmaking k on k.aanvraag = o.aanvraag and k.volgnummer = o.besluit where o.kenmerk = new.kenmerk) then
       raise exception 'zonder bekendgemaakt besluit is er niets om te betalen' using errcode = 'check_violation';
     end if;
     return new;
   end
   $$`,
  `create or replace trigger betaalpoging_bewaak before insert on betaalpoging
     for each row execute function betaalpoging_bewaak()`,
  `create or replace function betaalantwoord_bewaak() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
   declare
     stand text;
     laatste integer;
   begin
     ${WACHT_OP_ELKAAR}
     stand := ${LAATSTE_STAND};
     laatste := ${LAATSTE_POGING};
     if new.volgnummer <> 1 + coalesce((select max(a.volgnummer) from betaalantwoord a where a.kenmerk = new.kenmerk), 0) then
       raise exception 'een antwoord sluit aan op het vorige' using errcode = 'check_violation';
     end if;
     if new.soort = 'niet bekend' then
       if stand is not null or laatste = 0 or new.poging is distinct from laatste
           or exists (select 1 from betaalantwoord a where a.kenmerk = new.kenmerk and a.poging = laatste) then
         raise exception 'niet bekend hoort één keer bij de laatste poging, zolang er geen ander antwoord is' using errcode = 'check_violation';
       end if;
     elsif not coalesce(case stand
         when 'aangenomen' then new.soort in ('uitgevoerd', 'geweigerd')
         when 'uitgevoerd' then new.soort = 'teruggeboekt'
         when 'geweigerd' then false
         when 'teruggeboekt' then false
         else new.soort in ('aangenomen', 'uitgevoerd', 'geweigerd')
       end, false) then
       raise exception 'het antwoord % volgt niet op %', new.soort, coalesce(stand, 'geen antwoord') using errcode = 'check_violation';
     end if;
     return new;
   end
   $$`,
  `create or replace trigger betaalantwoord_bewaak before insert on betaalantwoord
     for each row execute function betaalantwoord_bewaak()`,
  `create or replace function betaalbeslissing_bewaak() returns trigger language plpgsql set search_path = public, pg_temp as $$
   declare
     opdracht betaalopdracht%rowtype;
   begin
     ${WACHT_OP_ELKAAR}
     select * into opdracht from betaalopdracht o where o.kenmerk = new.kenmerk;
     if new.poging <> ${LAATSTE_POGING} or ${LAATSTE_STAND} is not null
         or not exists (select 1 from betaalantwoord a
           where a.kenmerk = new.kenmerk and a.poging = new.poging and a.soort = 'niet bekend') then
       raise exception 'beslissen kan alleen als het financiële systeem de laatste poging niet kent' using errcode = 'check_violation';
     end if;
     if (new.tijdstip at time zone 'Europe/Amsterdam')::date <= (select (p.tijdstip at time zone 'Europe/Amsterdam')::date
         from betaalpoging p where p.kenmerk = new.kenmerk and p.nummer = new.poging) then
       raise exception 'beslissen kan op zijn vroegst een dag na de poging' using errcode = 'check_violation';
     end if;
     if new.actor in (
         select vastgesteld_door from inkomensbesluit where aanvraag = opdracht.aanvraag and volgnummer = opdracht.besluit
         union all select actor from inkomensbesluitconcept where aanvraag = opdracht.aanvraag and volgnummer = opdracht.besluit
         union all select actor from inkomensaanbieding where aanvraag = opdracht.aanvraag and volgnummer = opdracht.besluit
         union all select actor from inkomensbeoordeling where aanvraag = opdracht.aanvraag
         union all select actor from inkomensberekening where aanvraag = opdracht.aanvraag
         union all select vastgelegd_door from inkomensfeit where aanvraag = opdracht.aanvraag and herkomst = 'medewerker'
         union all select actor from betaalrekening where kenmerk = new.kenmerk and volgnummer > 1) then
       raise exception 'wie voorbereidde of vaststelde, beslist niet over het betalen (R-069)' using errcode = 'check_violation';
     end if;
     return new;
   end
   $$`,
  `create or replace trigger betaalbeslissing_bewaak before insert on betaalbeslissing
     for each row execute function betaalbeslissing_bewaak()`,
  `create or replace function betaalrekening_na_poging() returns trigger language plpgsql set search_path = public, pg_temp as $$
   begin
     ${WACHT_OP_ELKAAR}
     if exists (select 1 from betaalpoging p where p.kenmerk = new.kenmerk)
         or exists (select 1 from betaalantwoord a where a.kenmerk = new.kenmerk) then
       raise exception 'na de eerste poging ligt het rekeningnummer vast (ADR-0049)' using errcode = 'check_violation';
     end if;
     return new;
   end
   $$`,
  `create or replace trigger betaalrekening_na_poging before insert on betaalrekening
     for each row execute function betaalrekening_na_poging()`,
  `do $$
   declare
     inkomen text := 'inkomen_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select on betaalpoging, betaalantwoord, betaalbeslissing to %I', inkomen);
     execute format('grant insert on betaalbeslissing to %I', inkomen);
   end
   $$`,
] as const;

// Een poging kan een betaling zijn: terug kan alleen zolang er geen is.
const STAPPEN_DOWN = [
  `do $$
   begin
     if to_regclass('public.betaalantwoord') is not null then
       if exists (select 1 from betaalpoging) or exists (select 1 from betaalantwoord) then
         raise exception 'er is een betaling aangeboden; het betaaljournaal gaat niet weg (ADR-0049)';
       end if;
     end if;
   end
   $$`,
  `drop trigger if exists betaalrekening_na_poging on betaalrekening`,
  `drop table if exists betaalbeslissing, betaalantwoord, betaalpoging`,
  `drop function if exists betaalrekening_na_poging(), betaalbeslissing_bewaak(), betaalantwoord_bewaak(), betaalpoging_bewaak()`,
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
