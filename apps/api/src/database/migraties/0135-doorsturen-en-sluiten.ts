import { type Kysely, sql } from 'kysely';

// Een melding doorsturen, en een zaak sluiten zonder besluit, bij de Wmo (R-091 en R-092 in docs/context/wmo-aanvraag/regels.md; ADR-0055).
//
// - `doorsturing`: naar welke gemeente of instantie, op welke dag en waarom. Hoogstens één per melding, en niet terug te draaien.
// - `zaaksluiting`: elke keer sluiten en elke keer heropenen is een rij; de laatste telt. `andere_zaak` is het zaaknummer van de zaak die
//   doorloopt, zonder verwijzing: die zaak kan eerder worden vernietigd dan deze. `bij_aanvraag`: de zaak ging open doordat er alsnog een aanvraag kwam.
// - `gesloten_melding`: de ene plek die zegt of een zaak gesloten is. Elke lijst leest haar, en `lopende_termijnen` (0134) ook.
// - `beeindigde_aanvraag`: elke aanvraag waar geen besluit meer op komt: ingetrokken, doorgestuurd of nu gesloten. De tellingen voor de beheerder (0117,
//   0119 en 0122) keken tot nu alleen naar ingetrokken, en zouden zo'n zaak blijven meetellen.
// - `bericht_zonder_mail`: waarover geen mail meer uitgaat, omdat de cliënt is overleden. De kennisgever ziet alleen welke berichten, niet bij
//   welke zaak en niet waarom.
// - `bericht`: twee nieuwe soorten, `doorgestuurd` en `zaak gesloten`.
//
// De app-rol leest en voegt toe, en wijzigt niets. De vernietiger verwijdert ze met de zaak.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const TABELLEN = ['doorsturing', 'zaaksluiting'] as const;
const SOORTEN = [
  'ontvangstbevestiging',
  'voorkeur opnieuw instellen',
  'verslag',
  'ontvangstbevestiging aanvraag',
  'beschikking',
  'aanvraag ingetrokken',
  'reactie gevraagd',
  'aanvulling gevraagd',
];
const ERBIJ = ['doorgestuurd', 'zaak gesloten'];
const lijst = (waarden: readonly string[]) => waarden.map((w) => `'${w}'`).join(', ');
const soortcheck = (soorten: readonly string[], erbij = '') => [
  `alter table bericht drop constraint if exists bericht_soort_geldig`,
  `alter table bericht add constraint bericht_soort_geldig check (soort in (${lijst(soorten)})) ${erbij}`,
];

// Een gesloten zaak heeft geen lopende termijn. De rest van de functie blijft zoals 0134 haar maakte, met dezelfde rechten.
const LOOPT = `m.status <> 'afgerond'`;
const LOOPT_EN_IS_OPEN = `${LOOPT} and not exists (select 1 from public.gesloten_melding g where g.melding = m.id)`;
const inLopendeTermijnen = (van: string, naar: string, kentGesloten: boolean) => `do $buiten$
  declare
    oud text := pg_get_functiondef('public.lopende_termijnen(text)'::regprocedure);
    nieuw text := replace(oud, $van$${van}$van$, $naar$${naar}$naar$);
  begin
    if (position('gesloten_melding' in oud) > 0) = ${kentGesloten} then
      if nieuw = oud then raise exception 'lopende_termijnen is anders dan verwacht'; end if;
      execute nieuw;
    end if;
  end
  $buiten$`;

// De views en de functie van 0117, 0119 en 0122 blijven zoals ze waren, met dezelfde rechten; alleen welke aanvragen eraf vallen, verandert.
const TELLINGEN = ['aangeboden_ondertekening', 'aangeboden_product', 'aanvraag_per_voorziening'];
const inTellingen = (van: string, naar: string) => `do $buiten$
  declare
    telling text;
    oud text;
    nieuw text;
  begin
    foreach telling in array array[${lijst(TELLINGEN)}] loop
      oud := pg_get_viewdef(telling::regclass);
      nieuw := replace(oud, 'FROM ${van} i', 'FROM ${naar} i');
      if nieuw <> oud then
        execute format('create or replace view %I with (security_barrier = true) as %s', telling, nieuw);
      elsif position('FROM ${naar} i' in oud) = 0 then
        raise exception '% is anders dan verwacht', telling;
      end if;
    end loop;
    oud := pg_get_functiondef('public.aangeboden_per_toets()'::regprocedure);
    nieuw := replace(oud, 'public.${van} i', 'public.${naar} i');
    if nieuw <> oud then
      execute nieuw;
    elsif position('public.${naar} i' in oud) = 0 then
      raise exception 'aangeboden_per_toets is anders dan verwacht';
    end if;
  end
  $buiten$`;

const OPDRACHTEN = [
  `create table if not exists doorsturing (
    melding text not null references melding (id),
    soort text not null,
    naar text not null,
    doorgestuurd_op date not null,
    reden text not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint doorsturing_pk primary key (melding),
    constraint doorsturing_soort_geldig check (soort in ('andere gemeente', 'andere instantie')),
    constraint doorsturing_gevuld check (naar <> '' and reden <> ''),
    constraint doorsturing_niet_in_de_toekomst check (doorgestuurd_op <= (tijdstip at time zone 'Europe/Amsterdam')::date)
  )`,
  `create table if not exists zaaksluiting (
    melding text not null references melding (id),
    volgnummer integer not null,
    handeling text not null,
    reden text,
    laten_weten_op date,
    weg text,
    andere_zaak text,
    bij_aanvraag boolean not null default false,
    actor text not null,
    tijdstip timestamptz not null,
    constraint zaaksluiting_pk primary key (melding, volgnummer),
    constraint zaaksluiting_om_en_om check (volgnummer >= 1 and handeling = case volgnummer % 2 when 1 then 'gesloten' else 'heropend' end),
    constraint zaaksluiting_past_bij_reden check (case
      when handeling = 'heropend' then num_nonnulls(reden, laten_weten_op, weg, andere_zaak) = 0
      when bij_aanvraag then false
      when reden = 'cliënt wil niet verder' then num_nulls(laten_weten_op, weg) = 0 and andere_zaak is null
      when reden = 'dubbel' then andere_zaak is not null and num_nonnulls(laten_weten_op, weg) = 0
      when reden in ('geen aanvraag gedaan', 'overleden') then num_nonnulls(laten_weten_op, weg, andere_zaak) = 0
      else false end),
    constraint zaaksluiting_weg_geldig check (weg in ('brief', 'e-mail', 'telefoon', 'balie')),
    constraint zaaksluiting_niet_in_de_toekomst check (laten_weten_op <= (tijdstip at time zone 'Europe/Amsterdam')::date)
  )`,
  `create or replace view gesloten_melding with (security_barrier = true) as
    select s.melding, s.reden, s.tijdstip as gesloten_op
    from zaaksluiting s
    where s.handeling = 'gesloten'
      and not exists (select 1 from zaaksluiting l where l.melding = s.melding and l.volgnummer > s.volgnummer)`,
  `create or replace view beeindigde_aanvraag with (security_barrier = true) as
    select i.aanvraag from aanvraagintrekking i
    union
    select a.id from aanvraag a
    where exists (select 1 from doorsturing d where d.melding = a.melding)
      or exists (select 1 from gesloten_melding g where g.melding = a.melding)`,
  inTellingen('aanvraagintrekking', 'beeindigde_aanvraag'),
  `create or replace view bericht_zonder_mail with (security_barrier = true) as
    select b.id as bericht from bericht b join gesloten_melding g on g.melding = b.melding where g.reden = 'overleden'`,
  ...soortcheck([...SOORTEN, ...ERBIJ]),
  `alter table bericht drop constraint if exists bericht_einde_bij_melding`,
  `alter table bericht add constraint bericht_einde_bij_melding check (soort not in (${lijst(ERBIJ)}) or melding is not null)`,
  `create unique index if not exists bericht_doorsturing_per_melding on bericht (melding) where soort = 'doorgestuurd'`,
  inLopendeTermijnen(LOOPT, LOOPT_EN_IS_OPEN, false),
  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select, insert on ${TABELLEN.join(', ')} to %I', 'app_' || gemeente);
     execute format('grant select on gesloten_melding to %I', 'app_' || gemeente);
     execute format('grant select (melding, gesloten_op) on gesloten_melding to %I', 'teambeheer_' || gemeente);
     execute format('grant select on bericht_zonder_mail to %I', 'kennisgever_' || gemeente);
     execute format('grant delete on ${TABELLEN.join(', ')} to %I', 'vernietiger_' || gemeente);
     ${TABELLEN.map((t) => `execute format('grant select (melding) on ${t} to %I', 'vernietiger_' || gemeente);`).join('\n     ')}
   end
   $$`,
] as const;

// Terug kan alleen zolang er niets is doorgestuurd of gesloten: dat zou anders stil verdwijnen, en de zaak weer openstaan. Een bericht blijft
// staan: de check geldt daarna alleen voor nieuwe rijen (`not valid`), zoals in 0133.
const TERUG = [
  `do $$
   declare
     gevuld boolean;
   begin
     if to_regclass('public.doorsturing') is not null and to_regclass('public.zaaksluiting') is not null then
       execute 'select exists (select 1 from doorsturing) or exists (select 1 from zaaksluiting)' into gevuld;
       if gevuld then
         raise exception 'er is een zaak doorgestuurd of gesloten; de tabellen gaan niet weg';
       end if;
     end if;
   end
   $$`,
  inLopendeTermijnen(LOOPT_EN_IS_OPEN, LOOPT, true),
  inTellingen('beeindigde_aanvraag', 'aanvraagintrekking'),
  `drop view if exists beeindigde_aanvraag`,
  `drop view if exists bericht_zonder_mail`,
  `drop view if exists gesloten_melding`,
  `drop table if exists zaaksluiting`,
  `drop table if exists doorsturing`,
  `drop index if exists bericht_doorsturing_per_melding`,
  `alter table bericht drop constraint if exists bericht_einde_bij_melding`,
  ...soortcheck(SOORTEN, 'not valid'),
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
