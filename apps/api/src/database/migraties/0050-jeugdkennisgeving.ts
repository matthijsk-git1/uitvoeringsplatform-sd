import { type Kysely, sql } from 'kysely';

// De kennisgeving bij een bericht van Jeugd (ADR-0031, aanvulling 2026-12-22, optie 2A; R-037, R-039 en R-043 in
// docs/context/jeugd/regels.md).
//
// - `jeugdkennisgeving`: elke poging van de kennisgever, zoals `kennisgevingverzending` (0017) voor de Wmo; alleen toevoegen, en
//   hoogstens één afgeronde per bericht. Twee redenen meer dan bij de Wmo: `niet meer bevoegd` (geen mail, ook later niet) en
//   `gezagsbron` (de bron zweeg; later opnieuw).
// - `jeugdbericht_voor_kennisgeving`: de berichten waarover nog geen afgeronde poging is, met wat de toets van het gezag nodig
//   heeft: de BSN's van ouder en kind, de geboortedatum en of er een blokkade geldt. Zonder de inhoud van het bericht. Is een
//   bericht afgehandeld, dan staat het er niet meer in, en leest de kennisgever ook de BSN's niet meer (dreigingsmodel JG-I4).
// - De rol kennisgever_<gemeente> leest de view en niet de tabellen eronder, voegt een poging en een vaststelling
//   (`jeugdbevoegdheid`) toe, en leest de aanwijzingen van de nagebootste gezagsbron.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const OPDRACHTEN = [
  `create table if not exists jeugdkennisgeving (
    id text primary key default gen_random_uuid()::text,
    bericht text not null references jeugdbericht (id),
    tijdstip timestamptz not null,
    uitkomst text not null,
    reden text,
    voorkeur text references kennisgevingvoorkeur (id),
    constraint jeugdkennisgeving_uitkomst_geldig check (coalesce(
      (uitkomst = 'verstuurd' and reden is null and voorkeur is not null)
      or (uitkomst = 'mislukt' and reden in ('mailserver', 'gezagsbron') and voorkeur is not null)
      or (uitkomst = 'niet verstuurd' and reden = 'niet meer bevoegd' and voorkeur is not null)
      or (uitkomst = 'niet verstuurd' and reden in ('geen adres', 'afgemeld', 'opnieuw instellen')), false))
  )`,
  `create index if not exists jeugdkennisgeving_bericht on jeugdkennisgeving (bericht, tijdstip)`,
  `create unique index if not exists jeugdkennisgeving_afgerond on jeugdkennisgeving (bericht) where uitkomst <> 'mislukt'`,
  `create or replace view jeugdbericht_voor_kennisgeving with (security_barrier = true) as
    select b.id, b.aanvraag, b.persoon, b.soort, b.datum, b.toegankelijk_op,
      ouder.bsn as bsn_ouder, kind.id as jeugdige, kind.bsn as bsn_jeugdige, kind.geboortedatum,
      coalesce((select k.soort = 'geblokkeerd' from jeugdblokkade k
        where k.ouder = b.persoon and k.jeugdige = kind.id order by k.nummer desc limit 1), false) as geblokkeerd
    from jeugdbericht b
    join persoon ouder on ouder.id = b.persoon
    join jeugdbetrokkenheid t on t.aanvraag = b.aanvraag and t.rol = 'jeugdige'
    join persoon kind on kind.id = t.persoon
    where not exists (select 1 from jeugdkennisgeving g where g.bericht = b.id and g.uitkomst <> 'mislukt')`,
  `do $$
   declare
     kennisgever text := 'kennisgever_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select on jeugdbericht_voor_kennisgeving, nagebootste_gezagsbron_aanwijzing to %I', kennisgever);
     execute format('grant select, insert on jeugdkennisgeving to %I', kennisgever);
     execute format('grant insert on jeugdbevoegdheid to %I', kennisgever);
   end
   $$`,
] as const;

// De pogingen zijn bewijs (Awb 2:10): terug kan alleen zolang er geen is.
const TERUG = [
  `do $$
   declare
     kennisgever text := 'kennisgever_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     if to_regclass('public.jeugdkennisgeving') is not null then
       if exists (select 1 from jeugdkennisgeving) then
         raise exception 'er zijn kennisgevingen bij berichten van Jeugd; de tabel gaat niet weg';
       end if;
     end if;
     execute format('revoke select on nagebootste_gezagsbron_aanwijzing from %I', kennisgever);
     execute format('revoke insert on jeugdbevoegdheid from %I', kennisgever);
   end
   $$`,
  `drop view if exists jeugdbericht_voor_kennisgeving`,
  `drop table if exists jeugdkennisgeving`,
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
