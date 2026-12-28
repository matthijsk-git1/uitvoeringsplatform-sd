import { type Kysely, sql } from 'kysely';

// Een dossier bijzondere bijstand vernietigen (R-073 in docs/context/inkomen/regels.md; ADR-0041 en ADR-0050, aanvulling 2026-12-27).
//
// - `vernietigingsverklaring` blijft één tabel. Ze noemt nu het domein, en een termijn in jaren of in weken: een afgebroken aanvraag blijft zes weken (B-052, 8.4.1).
//   Wat er stond, is van de Wmo.
// - Een ander dossier van dezelfde inwoner kan rekenen met draagkracht die in het vernietigde dossier is vastgesteld. Dan blijven alleen de periode en de bedragen
//   [P] (P4): een vaststelling verliest haar aanvraag, berekening, reden en maker, en wat het dossier verbruikte telt op in één getal bij de periode. Zodra geen
//   dossier de periode nog gebruikt, gaat ze helemaal weg.
// - Dat doet `draagkracht_zonder_dossier`, met de rechten van de beheerrol. De vernietiger wijzigt dus zelf niets, en ziet geen bedrag. De functie weigert zonder
//   verklaring: ze is alleen te gebruiken voor een dossier dat in dezelfde transactie weggaat.
// - `vernietiger_<gemeente>` verwijdert uit de tabellen van een dossier en van een betaling, en leest alleen de kolommen waarop ze zoekt of toetst: nummers, het
//   team, de soort van een besluit, dagen, en wie wanneer akkoord gaf. Geen naam, bedrag, rekeningnummer of tekst.
//
// Een nieuwe tabel onder `inkomensaanvraag` of `betaalopdracht` hoort in VERWIJDEREN: de vreemde sleutels zijn `no action`, dus zonder het recht mislukt het
// vernietigen in plaats van iets achter te laten.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

/** De tabellen van een dossier, met de kolommen die de vernietiger daarvan leest. Hier mag ze verwijderen. */
const VERWIJDEREN: Readonly<Record<string, readonly string[]>> = {
  gevonden_betaling_uitkomst: ['kenmerk', 'aanvraag'],
  gevonden_betaling: ['kenmerk'],
  betaling_nagegaan: ['kenmerk'],
  betaalvergelijking: ['kenmerk'],
  betaalafhandeling: ['kenmerk'],
  betaalbeslissing: ['kenmerk'],
  betaalantwoord: ['kenmerk'],
  betaalpoging: ['kenmerk'],
  betaalvrijgave: ['kenmerk'],
  betaalrekening: ['kenmerk'],
  betaalopdracht: ['kenmerk', 'aanvraag'],
  inkomenskennisgeving: ['bericht'],
  inkomensbericht: ['id', 'aanvraag'],
  inkomensbekendmaking: ['aanvraag', 'volgnummer', 'bezwaar_tot'],
  inkomensinstemming: ['aanvraag'],
  inkomensrekening: ['aanvraag'],
  inkomensbesluit: ['aanvraag', 'volgnummer', 'soort'],
  inkomensterugsturing: ['aanvraag'],
  inkomensaanbieding: ['aanvraag'],
  inkomensbesluitconcept: ['aanvraag'],
  inkomensberekening_andere_kosten: ['aanvraag'],
  inkomensberekening_parameter: ['aanvraag'],
  inkomensberekening_feit: ['aanvraag'],
  inkomensberekening: ['aanvraag'],
  inkomensontvangst: ['aanvraag'],
  inkomensaanvulling: ['aanvraag'],
  inkomensbeoordeling: ['aanvraag'],
  inkomensmelding: ['aanvraag'],
  inkomenssluiting: ['aanvraag'],
  inkomensafhandeling: ['aanvraag'],
  inkomensraadsbesluit: ['aanvraag'],
  inkomensfeit: ['aanvraag'],
  inkomensdocument: ['aanvraag', 'objectsleutel'],
  inkomensoppakking: ['aanvraag'],
  inkomenstoewijzing: ['aanvraag'],
  // De kolom met de persoon had ze al (migratie 0089).
  inkomensaanvraag: ['id', 'zaaknummer', 'team', 'koppelherkomst'],
};

/** Wat blijft of van alle dossiers samen is: alleen lezen. */
const LEZEN: Readonly<Record<string, readonly string[]>> = {
  gesloten_inkomensdossier: ['aanvraag', 'gesloten_op'],
  // Niet de reden: die is vrije tekst.
  inkomensvernietigingsoordeel: ['volgnummer', 'aanvraag', 'oordeel', 'gesloten_op', 'einddatum', 'actor', 'tijdstip'],
};

const ALLE_KOLOMMEN = Object.entries({ ...VERWIJDEREN, ...LEZEN });
const rechten = (werkwoord: 'grant' | 'revoke', wie: 'to' | 'from') => [
  `execute format('${werkwoord} delete on ${Object.keys(VERWIJDEREN).join(', ')} ${wie} %I', vernietiger);`,
  ...ALLE_KOLOMMEN.map(
    ([tabel, kolommen]) =>
      `execute format('${werkwoord} select (${kolommen.join(', ')}) on ${tabel} ${wie} %I', vernietiger);`,
  ),
  `execute format('${werkwoord} execute on function draagkracht_zonder_dossier(text) ${wie} %I', vernietiger);`,
];
const metVernietiger = (opdrachten: readonly string[]) => `do $$
   declare
     vernietiger text := 'vernietiger_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     ${opdrachten.join('\n     ')}
   end
   $$`;

/** De bewaking van 0098. `vernietigd` is wat de periode van vernietigde dossiers onthield. */
const bewaak = (vernietigd: string) => `create or replace function draagkracht_bewaak() returns trigger
   language plpgsql set search_path = public, pg_temp as $$
   declare
     over bigint;
   begin
     perform pg_advisory_xact_lock(hashtextextended('inkomensinwoner:' || new.persoon, 0));
     if tg_table_name = 'draagkrachtperiode' then
       if exists (select 1 from draagkrachtperiode p
           where p.persoon = new.persoon and p.vanaf <= new.tot_en_met and new.vanaf <= p.tot_en_met) then
         raise exception 'deze periode overlapt een andere van dezelfde inwoner (R-065)' using errcode = 'exclusion_violation';
       end if;
     elsif tg_table_name = 'draagkrachtvaststelling' then
       if new.volgnummer > 1 and not exists (select 1 from draagkrachtvaststelling v
           where v.persoon = new.persoon and v.vanaf = new.vanaf and v.volgnummer = new.volgnummer - 1 and v.bedrag > new.bedrag) then
         raise exception 'binnen een periode gaat de draagkracht alleen omlaag (R-065)' using errcode = 'check_violation';
       end if;
     elsif new.nummer = 0 then
       select v.bedrag - (select coalesce(sum(g.bedrag), 0) from draagkrachtverbruik g where g.persoon = new.persoon and g.vanaf = new.vanaf)${vernietigd}
         into over from draagkrachtvaststelling v
         where v.persoon = new.persoon and v.vanaf = new.vanaf order by v.volgnummer desc limit 1;
       if over is null or new.bedrag > greatest(over, 0) then
         raise exception 'er is minder draagkracht over dan dit besluit verbruikt (R-065)' using errcode = 'check_violation';
       end if;
     end if;
     return new;
   end
   $$`;

const STAPPEN_UP = [
  `alter table vernietigingsverklaring add column if not exists domein text not null default 'wmo'`,
  `alter table vernietigingsverklaring add column if not exists bewaartermijn_weken integer`,
  `alter table vernietigingsverklaring alter column bewaartermijn_jaren drop not null`,
  `alter table vernietigingsverklaring drop constraint if exists vernietigingsverklaring_domein_geldig`,
  `alter table vernietigingsverklaring add constraint vernietigingsverklaring_domein_geldig check (domein in ('wmo', 'inkomen'))`,
  `alter table vernietigingsverklaring drop constraint if exists vernietigingsverklaring_termijn_geldig`,
  `alter table vernietigingsverklaring add constraint vernietigingsverklaring_termijn_geldig check (
    num_nonnulls(bewaartermijn_jaren, bewaartermijn_weken) = 1
    and coalesce(bewaartermijn_jaren between 1 and 200, true) and coalesce(bewaartermijn_weken between 1 and 520, true)
    and (domein = 'inkomen' or bewaartermijn_weken is null))`,

  `alter table draagkrachtperiode add column if not exists verbruikt_door_vernietigde integer not null default 0`,
  `alter table draagkrachtperiode drop constraint if exists draagkrachtperiode_verbruikt_geldig`,
  `alter table draagkrachtperiode add constraint draagkrachtperiode_verbruikt_geldig check (verbruikt_door_vernietigde >= 0)`,
  ...['aanvraag', 'berekening', 'actor', 'tijdstip'].map(
    (kolom) => `alter table draagkrachtvaststelling alter column ${kolom} drop not null`,
  ),
  `alter table draagkrachtvaststelling drop constraint if exists draagkrachtvaststelling_reden_geldig`,
  `alter table draagkrachtvaststelling add constraint draagkrachtvaststelling_reden_geldig
    check (case when aanvraag is null then reden is null
      else (volgnummer = 1) = (reden is null) and btrim(reden) <> '' and length(reden) <= 500 end)`,
  `alter table draagkrachtvaststelling drop constraint if exists draagkrachtvaststelling_dossier_geldig`,
  `alter table draagkrachtvaststelling add constraint draagkrachtvaststelling_dossier_geldig
    check (num_nonnulls(aanvraag, berekening, actor, tijdstip) in (0, 4))`,
  bewaak(`
           - (select p.verbruikt_door_vernietigde from draagkrachtperiode p where p.persoon = new.persoon and p.vanaf = new.vanaf)`),

  // De sleutel van de lock is die van `vergrendelInwoner` in `inkomenswerk-opslag.ts`: een besluit van dezelfde inwoner wacht.
  `create or replace function draagkracht_zonder_dossier(_aanvraag text) returns void
   language plpgsql security definer set search_path = public, pg_temp as $$
   declare
     inwoner text;
   begin
     if not exists (select 1 from vernietigingsverklaring v where v.zaak = _aanvraag and v.domein = 'inkomen') then
       raise exception 'zonder verklaring van vernietiging blijft de draagkracht staan (R-073)' using errcode = 'check_violation';
     end if;
     select a.persoon into inwoner from inkomensaanvraag a where a.id = _aanvraag;
     if inwoner is null then
       return;
     end if;
     perform pg_advisory_xact_lock(hashtextextended('inkomensinwoner:' || inwoner, 0));
     update draagkrachtperiode p set verbruikt_door_vernietigde = p.verbruikt_door_vernietigde + v.bedrag
       from (select g.vanaf, sum(g.bedrag) as bedrag from draagkrachtverbruik g where g.aanvraag = _aanvraag group by g.vanaf) v
       where p.persoon = inwoner and p.vanaf = v.vanaf;
     delete from draagkrachtverbruik where aanvraag = _aanvraag;
     delete from inkomensberekening_draagkracht where aanvraag = _aanvraag;
     update draagkrachtvaststelling set aanvraag = null, berekening = null, actor = null, tijdstip = null, reden = null
       where aanvraag = _aanvraag;
     delete from draagkrachtvaststelling w
       where w.persoon = inwoner
         and not exists (select 1 from draagkrachtvaststelling v where v.persoon = inwoner and v.vanaf = w.vanaf and v.aanvraag is not null)
         and not exists (select 1 from draagkrachtverbruik g where g.persoon = inwoner and g.vanaf = w.vanaf)
         and not exists (select 1 from inkomensberekening_draagkracht b where b.persoon = inwoner and b.vanaf = w.vanaf);
     delete from draagkrachtperiode p
       where p.persoon = inwoner and not exists (select 1 from draagkrachtvaststelling v where v.persoon = inwoner and v.vanaf = p.vanaf);
   end
   $$`,
  `revoke all on function draagkracht_zonder_dossier(text) from public`,
  metVernietiger(rechten('grant', 'to')),
] as const;

const STAPPEN_DOWN = [
  `do $$
   begin
     if exists (select 1 from vernietigingsverklaring v where to_jsonb(v) ->> 'domein' = 'inkomen')
       or exists (select 1 from draagkrachtvaststelling where aanvraag is null) then
       raise exception 'er is een dossier bijzondere bijstand vernietigd; de verklaring en wat er bleef, gaan niet weg (R-073)';
     end if;
   end
   $$`,
  `do $$
   declare
     vernietiger text := 'vernietiger_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     if to_regprocedure('draagkracht_zonder_dossier(text)') is not null then
       ${rechten('revoke', 'from').join('\n       ')}
     end if;
   end
   $$`,
  `drop function if exists draagkracht_zonder_dossier(text)`,
  bewaak(''),
  `alter table draagkrachtvaststelling drop constraint if exists draagkrachtvaststelling_dossier_geldig`,
  `alter table draagkrachtvaststelling drop constraint if exists draagkrachtvaststelling_reden_geldig`,
  `alter table draagkrachtvaststelling add constraint draagkrachtvaststelling_reden_geldig
    check ((volgnummer = 1) = (reden is null) and btrim(reden) <> '' and length(reden) <= 500)`,
  ...['aanvraag', 'berekening', 'actor', 'tijdstip'].map(
    (kolom) => `alter table draagkrachtvaststelling alter column ${kolom} set not null`,
  ),
  `alter table draagkrachtperiode drop column if exists verbruikt_door_vernietigde`,
  `alter table vernietigingsverklaring drop constraint if exists vernietigingsverklaring_termijn_geldig`,
  `alter table vernietigingsverklaring add constraint vernietigingsverklaring_termijn_geldig check (bewaartermijn_jaren between 1 and 200)`,
  `alter table vernietigingsverklaring alter column bewaartermijn_jaren set not null`,
  `alter table vernietigingsverklaring drop column if exists bewaartermijn_weken`,
  `alter table vernietigingsverklaring drop column if exists domein`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

// Een verklaring verandert nooit, en van een dossier dat weg is, komt niets terug: terug kan alleen zolang er geen vernietigd is.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
}
