import { type Kysely, sql } from 'kysely';

// De consulent rondt een toewijzing van jeugdhulp zelf af, en zegt hoe het met de hulp verder gaat (R-044, R-045 en R-046 in
// docs/context/jeugd/regels.md; ADR-0044, aanvulling 2026-12-24; AUD-027 en AUD-028).
//
// - `jeugdtaakafsluiting` krijgt een uitkomst uit een vaste lijst en een toelichting. Elke nieuwe afsluiting van een taak over de toewijzing
//   heeft ze allebei. Wat er al stond, heeft ze niet: daarom `not valid`, dan geldt de eis alleen voor nieuwe rijen. De app-rol voegt alleen
//   toe, dus een oude rij wijzigt nooit meer.
// - De index van 0052 stond één afsluiting per taak toe. Nu is dat één afronding per taak: een taak die vóór deze migratie is afgesloten
//   terwijl het bericht nog wachtte, staat weer open (R-044), en de consulent moet haar alsnog kunnen afronden. De oude rij blijft staan.
// - `ingetrokken_bericht`: het bericht dat de consulent daarbij introk. Hoogstens één keer.
// - De twee views van de verzender (0052 en 0055) laten een ingetrokken bericht weg: hij vraagt er het gezag niet meer voor op en leest de
//   inhoud niet meer. Van de tabel zelf leest hij alleen welk bericht is ingetrokken, nooit de uitkomst of de toelichting.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).
const eenPerTaak = (voorwaarde: string) => [
  `drop index if exists jeugdtaakafsluiting_een_per_toewijzingstaak`,
  `create unique index jeugdtaakafsluiting_een_per_toewijzingstaak
    on jeugdtaakafsluiting (toewijzingstaak) where ${voorwaarde}`,
];

const NIET_AANGENOMEN = `not exists (select 1 from jeugdverzendpoging p where p.bericht = b.id and p.uitkomst = 'aangenomen')`;
const NIET_INGETROKKEN = `not exists (select 1 from jeugdtaakafsluiting s where s.ingetrokken_bericht = b.id)`;

const views = (voorwaarde: string) => [
  // Woordelijk die van migratie 0052, op de voorwaarde na.
  `create or replace view jeugdbericht_te_verzenden with (security_barrier = true) as
    select b.id, b.toewijzing, b.gemaakt_op, t.aanvraag, t.toegewezen_op,
      ouder.id as ouder, ouder.bsn as bsn_ouder, kind.id as jeugdige, kind.bsn as bsn_jeugdige, kind.geboortedatum,
      coalesce((select k.soort = 'geblokkeerd' from jeugdblokkade k
        where k.ouder = ouder.id and k.jeugdige = kind.id order by k.nummer desc limit 1), false) as geblokkeerd,
      (select max(v.tijdstip) from jeugdbevoegdheid v
        where v.aanvraag = t.aanvraag and v.handeling = 'verzenden') as getoetst_op,
      (select v.uitkomst from jeugdbevoegdheid v
        where v.aanvraag = t.aanvraag and v.handeling = 'verzenden' order by v.tijdstip desc, v.id desc limit 1)
        as getoetste_uitkomst
    from jeugduitgaandbericht b
    join jeugdaanbiedertoewijzing t on t.id = b.toewijzing
    join jeugdbetrokkenheid o on o.aanvraag = t.aanvraag and o.rol = 'aanvrager'
    join persoon ouder on ouder.id = o.persoon
    join jeugdbetrokkenheid j on j.aanvraag = t.aanvraag and j.rol = 'jeugdige'
    join persoon kind on kind.id = j.persoon
    where ${voorwaarde}`,
  `create or replace view jeugdberichtinhoud_te_verzenden with (security_barrier = true) as
    select b.id, b.inhoud
    from jeugduitgaandbericht b
    where ${voorwaarde}`,
];

const OPDRACHTEN = [
  `alter table jeugdtaakafsluiting add column if not exists uitkomst text`,
  `alter table jeugdtaakafsluiting add column if not exists toelichting text`,
  `alter table jeugdtaakafsluiting add column if not exists ingetrokken_bericht text references jeugduitgaandbericht (id)`,

  `alter table jeugdtaakafsluiting drop constraint if exists jeugdtaakafsluiting_afronding_geldig`,
  `alter table jeugdtaakafsluiting add constraint jeugdtaakafsluiting_afronding_geldig check (
    uitkomst in ('hulp op een andere manier toegewezen', 'hulp gaat niet door', 'anders')
    and char_length(btrim(toelichting)) between 1 and 500)`,
  `alter table jeugdtaakafsluiting drop constraint if exists jeugdtaakafsluiting_afronding_verplicht`,
  `alter table jeugdtaakafsluiting add constraint jeugdtaakafsluiting_afronding_verplicht check (
    (taak = 'toewijzing') = (uitkomst is not null) and (uitkomst is null) = (toelichting is null)
    and (ingetrokken_bericht is null or uitkomst is not null)) not valid`,
  `create unique index if not exists jeugdtaakafsluiting_een_per_ingetrokken_bericht
    on jeugdtaakafsluiting (ingetrokken_bericht) where ingetrokken_bericht is not null`,
  ...eenPerTaak('toewijzingstaak is not null and uitkomst is not null'),

  ...views(`${NIET_AANGENOMEN} and ${NIET_INGETROKKEN}`),

  `do $$
   declare
     verzender text := 'ketenverzender_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select (ingetrokken_bericht) on jeugdtaakafsluiting to %I', verzender);
   end
   $$`,
] as const;

// Een uitkomst zegt hoe het met de hulp verder ging, en een ingetrokken bericht zou weer weggaan: terug kan alleen zolang er geen is.
const TERUG = [
  `do $$
   declare
     verzender text := 'ketenverzender_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     if exists (select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'jeugdtaakafsluiting' and column_name = 'uitkomst') then
       if exists (select 1 from jeugdtaakafsluiting where uitkomst is not null) then
         raise exception 'er zijn toewijzingen van jeugdhulp met een vastgelegde uitkomst; de kolommen gaan niet weg';
       end if;
       execute format('revoke select (ingetrokken_bericht) on jeugdtaakafsluiting from %I', verzender);
     end if;
   end
   $$`,
  ...views(NIET_AANGENOMEN),
  ...eenPerTaak('toewijzingstaak is not null'),
  `alter table jeugdtaakafsluiting drop constraint if exists jeugdtaakafsluiting_afronding_verplicht`,
  `alter table jeugdtaakafsluiting drop constraint if exists jeugdtaakafsluiting_afronding_geldig`,
  `alter table jeugdtaakafsluiting drop column if exists ingetrokken_bericht`,
  `alter table jeugdtaakafsluiting drop column if exists toelichting`,
  `alter table jeugdtaakafsluiting drop column if exists uitkomst`,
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
