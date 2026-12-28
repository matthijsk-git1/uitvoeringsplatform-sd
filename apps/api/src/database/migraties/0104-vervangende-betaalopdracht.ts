import { type Kysely, sql } from 'kysely';
import * as m0100 from './0100-betaalopdracht.js';
import * as m0102 from './0102-betaalpoging.js';

// Een vervangende betaalopdracht na een teruggave of een weigering om het rekeningnummer (R-069 in docs/context/inkomen/regels.md; ADR-0049, aanvulling
// 2026-12-26; V-I23, V-I27). Het vervolg van het betaaljournaal uit 0100 en 0102.
//
// - `betaalopdracht.vervangt`: de opdracht die terugkwam. Per aanvraag is er één eerste opdracht, en elke opdracht wordt hoogstens één keer vervangen. Vervangen kan
//   alleen als het financiële systeem de oude zelf afsloot: `teruggeboekt`, of `geweigerd` om het rekeningnummer terwijl van geen eerdere poging de uitkomst nog
//   open is. Er is dus nooit meer dan één opdracht per aanvraag die nog betaald kan worden.
// - Een nummer dat bij deze aanvraag is geweigerd, komt niet nog een keer bij een opdracht.
// - Wie een rekeningnummer vastlegde of de vervangende opdracht klaarzette, geeft haar niet vrij en beslist niet over een volgende poging.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

export const LAATSTE = (
  kolom: string,
  kenmerk: string,
) => `(select a.${kolom} from betaalantwoord a where a.kenmerk = ${kenmerk} and a.soort <> 'niet bekend'
    order by a.volgnummer desc limit 1)`;

/** Geweigerd om het rekeningnummer, terwijl van geen eerdere poging de uitkomst nog open is: dan is er zeker niets betaald, en kan er een vervangende opdracht komen. */
export const OM_REKENINGNUMMER_GEWEIGERD = (
  kenmerk: string,
) => `coalesce(${LAATSTE('soort', kenmerk)} = 'geweigerd' and ${LAATSTE('reden', kenmerk)} = 'rekeningnummer'
             and not exists (select 1 from betaalpoging p where p.kenmerk = ${kenmerk}
               and p.nummer < (select max(l.nummer) from betaalpoging l where l.kenmerk = ${kenmerk})
               and not exists (select 1 from betaalantwoord a where a.kenmerk = p.kenmerk and a.poging = p.nummer)), false)`;

/** Wie bij deze opdracht hoort en dus niet vrijgeeft of beslist (R-069). Dezelfde mensen als `BETROKKENEN` in `betaling-opslag.ts`. */
export const BETROKKENEN = `
         select vastgesteld_door from inkomensbesluit where aanvraag = opdracht.aanvraag and volgnummer = opdracht.besluit
         union all select actor from inkomensbesluitconcept where aanvraag = opdracht.aanvraag and volgnummer = opdracht.besluit
         union all select actor from inkomensaanbieding where aanvraag = opdracht.aanvraag and volgnummer = opdracht.besluit
         union all select actor from inkomensbeoordeling where aanvraag = opdracht.aanvraag
         union all select actor from inkomensberekening where aanvraag = opdracht.aanvraag
         union all select vastgelegd_door from inkomensfeit where aanvraag = opdracht.aanvraag and herkomst = 'medewerker'
         union all select vastgelegd_door from inkomensrekening where aanvraag = opdracht.aanvraag and herkomst = 'medewerker'
         union all select actor from betaalopdracht where aanvraag = opdracht.aanvraag and vervangt is not null
         union all select actor from betaalrekening where kenmerk = new.kenmerk and volgnummer > 1`;

const STAPPEN_UP = [
  `alter table betaalopdracht add column if not exists vervangt text`,
  `alter table betaalopdracht drop constraint if exists betaalopdracht_vervangt_bestaat`,
  `alter table betaalopdracht add constraint betaalopdracht_vervangt_bestaat foreign key (vervangt) references betaalopdracht (kenmerk)`,
  `alter table betaalopdracht drop constraint if exists betaalopdracht_een_per_aanvraag`,
  `create unique index if not exists betaalopdracht_een_per_aanvraag on betaalopdracht (aanvraag) where vervangt is null`,
  `create unique index if not exists betaalopdracht_een_keer_vervangen on betaalopdracht (vervangt)`,
  `create or replace function betaalopdracht_bewaak() returns trigger language plpgsql set search_path = public, pg_temp as $$
   declare
     oud betaalopdracht%rowtype;
   begin
     if not exists (select 1 from inkomensbesluit b
         join inkomensbekendmaking k on k.aanvraag = b.aanvraag and k.volgnummer = b.volgnummer
         where b.aanvraag = new.aanvraag and b.volgnummer = new.besluit and b.soort = 'toekenning' and b.bedrag = new.bedrag) then
       raise exception 'een betaalopdracht hoort bij een bekendgemaakte toekenning van hetzelfde bedrag' using errcode = 'check_violation';
     end if;
     if new.vervangt is not null then
       perform pg_advisory_xact_lock(hashtextextended('betaling:' || new.vervangt, 0));
       select * into oud from betaalopdracht o where o.kenmerk = new.vervangt;
       if (oud.aanvraag, oud.besluit, oud.bedrag) is distinct from (new.aanvraag, new.besluit, new.bedrag) then
         raise exception 'een vervangende opdracht hoort bij hetzelfde besluit' using errcode = 'check_violation';
       end if;
       if not (coalesce(${LAATSTE('soort', 'new.vervangt')} = 'teruggeboekt', false) or ${OM_REKENINGNUMMER_GEWEIGERD('new.vervangt')}) then
         raise exception 'vervangen kan alleen na een teruggave of een weigering om het rekeningnummer (ADR-0049)' using errcode = 'check_violation';
       end if;
     end if;
     return new;
   end
   $$`,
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
     if exists (select 1 from betaalopdracht deze
         join betaalopdracht eerder on eerder.aanvraag = deze.aanvraag and eerder.kenmerk <> deze.kenmerk
         join betaalantwoord a on a.kenmerk = eerder.kenmerk and a.soort = 'geweigerd' and a.reden = 'rekeningnummer'
         join betaalrekening r on r.kenmerk = eerder.kenmerk and r.rekeningnummer = new.rekeningnummer
           and r.volgnummer = (select max(l.volgnummer) from betaalrekening l where l.kenmerk = eerder.kenmerk)
         where deze.kenmerk = new.kenmerk) then
       raise exception 'dit rekeningnummer is bij deze aanvraag al geweigerd' using errcode = 'check_violation';
     end if;
     return new;
   end
   $$`,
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
     if new.actor in (${BETROKKENEN}) then
       raise exception 'wie voorbereidde of vaststelde, geeft niet vrij (R-069)' using errcode = 'check_violation';
     end if;
     return new;
   end
   $$`,
  `create or replace function betaalbeslissing_bewaak() returns trigger language plpgsql set search_path = public, pg_temp as $$
   declare
     opdracht betaalopdracht%rowtype;
   begin
     perform pg_advisory_xact_lock(hashtextextended('betaling:' || new.kenmerk, 0));
     select * into opdracht from betaalopdracht o where o.kenmerk = new.kenmerk;
     if new.poging <> coalesce((select max(p.nummer) from betaalpoging p where p.kenmerk = new.kenmerk), 0)
         or ${LAATSTE('soort', 'new.kenmerk')} is not null
         or not exists (select 1 from betaalantwoord a
           where a.kenmerk = new.kenmerk and a.poging = new.poging and a.soort = 'niet bekend') then
       raise exception 'beslissen kan alleen als het financiële systeem de laatste poging niet kent' using errcode = 'check_violation';
     end if;
     if (new.tijdstip at time zone 'Europe/Amsterdam')::date <= (select (p.tijdstip at time zone 'Europe/Amsterdam')::date
         from betaalpoging p where p.kenmerk = new.kenmerk and p.nummer = new.poging) then
       raise exception 'beslissen kan op zijn vroegst een dag na de poging' using errcode = 'check_violation';
     end if;
     if new.actor in (${BETROKKENEN}) then
       raise exception 'wie voorbereidde of vaststelde, beslist niet over het betalen (R-069)' using errcode = 'check_violation';
     end if;
     return new;
   end
   $$`,
] as const;

// Zonder de kolom is niet meer te zien welke opdracht welke verving: terug kan alleen zolang er geen vervangende is.
const STAPPEN_DOWN = [
  `do $$
   begin
     if exists (select 1 from information_schema.columns
         where table_schema = 'public' and table_name = 'betaalopdracht' and column_name = 'vervangt') then
       if exists (select 1 from betaalopdracht where vervangt is not null) then
         raise exception 'er is een vervangende betaalopdracht; het betaaljournaal gaat niet weg (ADR-0049)';
       end if;
     end if;
   end
   $$`,
  // De voorwaarde per aanvraag is een gewone index, of na een eerdere keer terug weer een constraint met dezelfde naam.
  `alter table betaalopdracht drop constraint if exists betaalopdracht_een_per_aanvraag`,
  `drop index if exists betaalopdracht_een_keer_vervangen, betaalopdracht_een_per_aanvraag`,
  `alter table betaalopdracht drop column if exists vervangt`,
  `alter table betaalopdracht add constraint betaalopdracht_een_per_aanvraag unique (aanvraag)`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

/** De functies van 0100 en 0102 komen terug door die twee nog een keer te draaien: ze zijn herhaalbaar. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
  await m0100.up(db);
  await m0102.up(db);
}
