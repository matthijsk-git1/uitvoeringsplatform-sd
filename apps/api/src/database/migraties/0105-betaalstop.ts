import { type Kysely, sql } from 'kysely';
import * as m0102 from './0102-betaalpoging.js';
import * as m0103 from './0103-betaler.js';
import * as m0104 from './0104-vervangende-betaalopdracht.js';

// Na een herstel uit een back-up staat het betalen van de gemeente stil (R-069 in docs/context/inkomen/regels.md; ADR-0049, "Na een herstel"; V-I10).
//
// - `betaalstop`: het herstel schrijft er een, in zijn eigen transactie. Zolang er een stop is zonder hervatting, weigert de database elke poging. Navragen gaat
//   door. `journaal_bekend` is onwaar als de database de back-up niet kende: dan weet niemand welke betalingen er na de back-up waren, en kan het betalen niet
//   aan. `sinds` is dan het laatste moment in de back-up.
// - `betaalvergelijking`: het betaalproces vroeg een opdracht zonder eindstand na bij het financiële systeem, na deze stop.
// - `betaling_nagegaan`: een mens keek naar een betaling waarvan het besluit er niet meer is. Vraagt de inwoner opnieuw aan, dan ziet de database niet dat het
//   geld er al is.
// - `betaalhervatting`: een mens zet het betalen weer aan. Pas als alles is vergeleken en nagegaan.
//
// Na een herstel kan er opnieuw worden besloten over dezelfde aanvraag. Een opdracht hoort bij het besluit van nu als dat er al was toen ze werd klaargezet, met
// hetzelfde bedrag. Hoort ze daar niet bij en is ze nooit aangeboden, dan gaat ze niet meer uit en mag een andere haar vervangen: haar vrijgave ging over het
// oude besluit. Is ze wel aangeboden, dan blijft ze staan en komt er geen tweede.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

export const STIL = `exists (select 1 from betaalstop s where not exists (select 1 from betaalhervatting h where h.stop = s.id))`;
/** De laatste stop die nog open is. */
export const LAATSTE_STOP = `(select s.id from betaalstop s where not exists (select 1 from betaalhervatting h where h.stop = s.id)
    order by s.begonnen_op desc, s.id desc limit 1)`;
export const ZONDER_EINDSTAND = `not exists (select 1 from betaalantwoord a where a.kenmerk = o.kenmerk
      and a.soort in ('uitgevoerd', 'geweigerd', 'teruggeboekt'))`;
/** Ook een vrijgegeven opdracht waar een andere voor in de plaats kwam, gaat nooit meer uit. */
export const NIET_VERVANGEN = `not exists (select 1 from betaalopdracht n where n.vervangt = o.kenmerk)`;
/** Er is een bekendgemaakte toekenning van hetzelfde bedrag bij opdracht `o`, en die voldoet aan `wanneer`. */
const besluit = (wanneer: string) => `exists (select 1 from inkomensbesluit b
      join inkomensbekendmaking k on k.aanvraag = b.aanvraag and k.volgnummer = b.volgnummer
      where b.aanvraag = o.aanvraag and b.volgnummer = o.besluit and b.soort = 'toekenning' and b.bedrag = o.bedrag and ${wanneer})`;
/** Opdracht `o` hoort bij het besluit van nu. */
const BIJ_BESLUIT = besluit('k.tijdstip <= o.klaargezet_op');
/** Ze mag uit: ze hoort bij het besluit van nu, of ze is al eens aangeboden en een mens wil het nog een keer. */
const MAG_UIT = besluit(`(k.tijdstip <= o.klaargezet_op
        or exists (select 1 from betaalpoging e where e.kenmerk = o.kenmerk))`);
/** Ze ging naar het financiële systeem, en het geld kan bij de inwoner zijn. Alleen na een teruggave of een weigering om het rekeningnummer is dat zeker niet zo (R-069). */
const MISSCHIEN_BETAALD = `(exists (select 1 from betaalpoging p where p.kenmerk = o.kenmerk) or exists (select 1 from betaalantwoord a where a.kenmerk = o.kenmerk))
        and not exists (select 1 from betaalantwoord a where a.kenmerk = o.kenmerk
          and (a.soort = 'teruggeboekt' or (a.soort = 'geweigerd' and a.reden = 'rekeningnummer')))`;
const laatste = (
  kolom: string,
  kenmerk: string,
) => `(select a.${kolom} from betaalantwoord a where a.kenmerk = ${kenmerk} and a.soort <> 'niet bekend'
    order by a.volgnummer desc limit 1)`;

/**
 * Weigert het hervatten zolang niet alles bekend, vergeleken en nagegaan is. Een oudere stop kan nog open zijn: vergeleken en nagegaan wordt er bij de laatste, en die
 * toetsing geldt voor alle. `nietBekend` zegt wanneer de betalingen van na de back-up nog niet bekend zijn.
 */
export const hervattingBewaak = (
  nietBekend: string,
) => `create or replace function betaalhervatting_bewaak() returns trigger language plpgsql set search_path = public, pg_temp as $$
 declare
   bij text := (select s.id from betaalstop s order by s.begonnen_op desc, s.id desc limit 1);
 begin
   if ${nietBekend} then
     raise exception 'de betalingen van na de back-up zijn niet bekend; het betalen blijft stil (ADR-0049)' using errcode = 'check_violation';
   end if;
   if exists (select 1 from betaalopdracht o where ${ZONDER_EINDSTAND} and ${NIET_VERVANGEN}
       and not exists (select 1 from betaalvergelijking v where v.stop = bij and v.kenmerk = o.kenmerk)) then
     raise exception 'nog niet elke opdracht is met het financiële systeem vergeleken (ADR-0049)' using errcode = 'check_violation';
   end if;
   if exists (select 1 from betaling_bij_besluit o where o.zonder_besluit
       and not exists (select 1 from betaling_nagegaan n where n.kenmerk = o.kenmerk)) then
     raise exception 'nog niet elke betaling zonder besluit is nagegaan (ADR-0049)' using errcode = 'check_violation';
   end if;
   return new;
 end
 $$`;

const STAPPEN_UP = [
  `create table if not exists betaalstop (
    id text primary key,
    journaal_bekend boolean not null,
    sinds timestamptz,
    begonnen_op timestamptz not null,
    actor text not null
  )`,
  `create table if not exists betaalvergelijking (
    stop text not null references betaalstop (id),
    kenmerk text not null references betaalopdracht (kenmerk),
    uitkomst text not null,
    tijdstip timestamptz not null,
    constraint betaalvergelijking_pkey primary key (stop, kenmerk),
    constraint betaalvergelijking_uitkomst_geldig check (uitkomst in ('gelijk', 'nieuwe stand', 'niet bekend', 'tegenspraak'))
  )`,
  `create table if not exists betaling_nagegaan (
    stop text not null references betaalstop (id),
    kenmerk text not null references betaalopdracht (kenmerk),
    actor text not null,
    rol text not null,
    tijdstip timestamptz not null,
    constraint betaling_nagegaan_pkey primary key (stop, kenmerk),
    constraint betaling_nagegaan_rol_geldig check (rol = 'uitkeringsadministrateur')
  )`,
  `create table if not exists betaalhervatting (
    stop text primary key references betaalstop (id),
    actor text not null,
    rol text not null,
    tijdstip timestamptz not null,
    constraint betaalhervatting_rol_geldig check (rol = 'uitkeringsadministrateur')
  )`,
  // Of een opdracht bij het besluit van nu hoort. `zonder_besluit`: ze hoort er niet bij, en het geld kan wel bij de inwoner zijn.
  `create or replace view betaling_bij_besluit as
    select o.kenmerk, ${BIJ_BESLUIT} as bij_besluit, not ${BIJ_BESLUIT} and ${MISSCHIEN_BETAALD} as zonder_besluit
    from betaalopdracht o`,
  hervattingBewaak(`not (select s.journaal_bekend from betaalstop s where s.id = new.stop)`),
  `create or replace trigger betaalhervatting_bewaak before insert on betaalhervatting
     for each row execute function betaalhervatting_bewaak()`,
  // Zoals in 0102, met de stop en het bedrag erbij, en een opnieuw genomen besluit.
  `create or replace function betaalpoging_bewaak() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
   begin
     perform pg_advisory_xact_lock(hashtextextended('betaling:' || new.kenmerk, 0));
     if ${STIL} then
       raise exception 'het betalen staat stil na een herstel (ADR-0049)' using errcode = 'check_violation';
     end if;
     if new.nummer <> 1 + coalesce((select max(p.nummer) from betaalpoging p where p.kenmerk = new.kenmerk), 0) then
       raise exception 'een poging sluit aan op de vorige' using errcode = 'check_violation';
     end if;
     if new.rekening <> (select max(r.volgnummer) from betaalrekening r where r.kenmerk = new.kenmerk) then
       raise exception 'er is een nieuwer rekeningnummer' using errcode = 'check_violation';
     end if;
     if ${laatste('soort', 'new.kenmerk')} is not null then
       raise exception 'het financiële systeem kent deze opdracht al' using errcode = 'check_violation';
     end if;
     if new.nummer > 1 and not exists (
         select 1 from betaalbeslissing b where b.kenmerk = new.kenmerk and b.poging = new.nummer - 1) then
       raise exception 'nog een keer aanbieden vraagt een beslissing van een mens (ADR-0049)' using errcode = 'check_violation';
     end if;
     if not exists (select 1 from betaalopdracht o where o.kenmerk = new.kenmerk and ${NIET_VERVANGEN} and ${MAG_UIT}) then
       raise exception 'zonder bekendgemaakt besluit is er niets om te betalen' using errcode = 'check_violation';
     end if;
     return new;
   end
   $$`,
  // Zoals in 0104, met erbij: een opdracht die nooit is aangeboden en niet bij het besluit van nu hoort. Die gaat nooit meer uit.
  `create or replace function betaalopdracht_bewaak() returns trigger language plpgsql set search_path = public, pg_temp as $$
   declare
     oud betaalopdracht%rowtype;
     aangeboden boolean;
   begin
     if not exists (select 1 from inkomensbesluit b
         join inkomensbekendmaking k on k.aanvraag = b.aanvraag and k.volgnummer = b.volgnummer
         where b.aanvraag = new.aanvraag and b.volgnummer = new.besluit and b.soort = 'toekenning' and b.bedrag = new.bedrag) then
       raise exception 'een betaalopdracht hoort bij een bekendgemaakte toekenning van hetzelfde bedrag' using errcode = 'check_violation';
     end if;
     if new.vervangt is not null then
       perform pg_advisory_xact_lock(hashtextextended('betaling:' || new.vervangt, 0));
       select * into oud from betaalopdracht o where o.kenmerk = new.vervangt;
       if (oud.aanvraag, oud.besluit) is distinct from (new.aanvraag, new.besluit) then
         raise exception 'een vervangende opdracht hoort bij hetzelfde besluit' using errcode = 'check_violation';
       end if;
       aangeboden := exists (select 1 from betaalpoging p where p.kenmerk = new.vervangt)
         or exists (select 1 from betaalantwoord a where a.kenmerk = new.vervangt);
       if aangeboden and oud.bedrag <> new.bedrag then
         raise exception 'een vervangende opdracht heeft hetzelfde bedrag (ADR-0049)' using errcode = 'check_violation';
       end if;
       if not (case when aangeboden
           then coalesce(${laatste('soort', 'new.vervangt')} = 'teruggeboekt'
             or (${laatste('soort', 'new.vervangt')} = 'geweigerd' and ${laatste('reden', 'new.vervangt')} = 'rekeningnummer'
               and not exists (select 1 from betaalpoging p where p.kenmerk = new.vervangt
                 and p.nummer < (select max(l.nummer) from betaalpoging l where l.kenmerk = new.vervangt)
                 and not exists (select 1 from betaalantwoord a where a.kenmerk = p.kenmerk and a.poging = p.nummer))), false)
           else not exists (select 1 from betaalopdracht o where o.kenmerk = new.vervangt and ${BIJ_BESLUIT}) end) then
         raise exception 'vervangen kan alleen na een teruggave of een weigering om het rekeningnummer (ADR-0049)' using errcode = 'check_violation';
       end if;
     end if;
     return new;
   end
   $$`,
  // Zoals in 0103. Tijdens een stop ook wat alleen is klaargezet; en `te_vergelijken` noemt de stop waarvoor een opdracht nog moet worden nagevraagd.
  `create or replace view betaling_voor_betaler with (security_barrier = true) as
    select o.kenmerk,
      coalesce((select max(p.nummer) from betaalpoging p where p.kenmerk = o.kenmerk), 0) as pogingen,
      coalesce((select max(a.volgnummer) from betaalantwoord a where a.kenmerk = o.kenmerk), 0) as antwoorden,
      array(select a.soort from betaalantwoord a where a.kenmerk = o.kenmerk and a.soort <> 'niet bekend' order by a.volgnummer) as standen,
      exists (select 1 from betaalantwoord a where a.kenmerk = o.kenmerk and a.soort = 'niet bekend'
        and a.poging = (select max(p.nummer) from betaalpoging p where p.kenmerk = o.kenmerk)) as niet_bekend,
      (select max(a.ontvangen_op) from betaalantwoord a where a.kenmerk = o.kenmerk and a.soort = 'uitgevoerd') as uitgevoerd_op,
      v.tijdstip as vrijgegeven_op,
      (select stop.id from ${LAATSTE_STOP} as stop (id) where ${ZONDER_EINDSTAND}
        and not exists (select 1 from betaalvergelijking g where g.stop = stop.id and g.kenmerk = o.kenmerk)) as te_vergelijken
    from betaalopdracht o
    left join betaalvrijgave v on v.kenmerk = o.kenmerk
      and v.rekening = (select max(r.volgnummer) from betaalrekening r where r.kenmerk = o.kenmerk)
    where (v.kenmerk is not null or ${STIL}
        or exists (select 1 from betaalpoging p where p.kenmerk = o.kenmerk)
        or exists (select 1 from betaalantwoord a where a.kenmerk = o.kenmerk))
      and ${NIET_VERVANGEN}
      and not exists (select 1 from betaalantwoord a where a.kenmerk = o.kenmerk and a.soort in ('geweigerd', 'teruggeboekt'))`,
  `create or replace view betaling_om_aan_te_bieden with (security_barrier = true) as
    select o.kenmerk, r.volgnummer as rekening, r.rekeningnummer, o.naam, o.bedrag
    from betaalopdracht o
    join betaalrekening r on r.kenmerk = o.kenmerk
      and r.volgnummer = (select max(n.volgnummer) from betaalrekening n where n.kenmerk = o.kenmerk)
    join betaalvrijgave v on v.kenmerk = r.kenmerk and v.rekening = r.volgnummer
    where ${MAG_UIT} and ${NIET_VERVANGEN} and not ${STIL}
      and not exists (select 1 from betaalantwoord a where a.kenmerk = o.kenmerk and a.soort <> 'niet bekend')
      and not exists (select 1 from betaalpoging p where p.kenmerk = o.kenmerk
        and not exists (select 1 from betaalbeslissing b where b.kenmerk = p.kenmerk and b.poging = p.nummer))`,
  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select on betaalstop, betaalvergelijking, betaling_nagegaan, betaalhervatting, betaling_bij_besluit to %I', 'inkomen_' || gemeente);
     execute format('grant insert on betaling_nagegaan, betaalhervatting to %I', 'inkomen_' || gemeente);
     execute format('grant insert on betaalvergelijking to %I', 'betaler_' || gemeente);
   end
   $$`,
] as const;

// Zonder de stop zou het betalen vanzelf weer beginnen.
const STAPPEN_DOWN = [
  `do $$
   begin
     if to_regclass('public.betaalstop') is not null then
       if exists (select 1 from betaalstop) then
         raise exception 'het betalen stond stil na een herstel; dat gaat niet weg (ADR-0049)';
       end if;
     end if;
   end
   $$`,
  `drop view if exists betaling_om_aan_te_bieden, betaling_voor_betaler, betaling_bij_besluit`,
  `drop table if exists betaalhervatting, betaling_nagegaan, betaalvergelijking, betaalstop`,
  `drop function if exists betaalhervatting_bewaak()`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

/** De functies en views van 0102 tot en met 0104 komen terug door die nog een keer te draaien: ze zijn herhaalbaar. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
  await m0102.up(db);
  await m0103.up(db);
  await m0104.up(db);
}
