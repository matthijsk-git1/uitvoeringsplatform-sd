import { type Kysely, sql } from 'kysely';

// Een aanvraag jeugdhulp doorsturen, en een Jeugdzaak sluiten zonder besluit (R-095 en R-096 in docs/context/jeugd/regels.md; ADR-0055). Zoals 0135
// bij de Wmo.
//
// - `jeugddoorsturing`: naar welke gemeente of instantie, op welke dag en waarom. Hoogstens één per aanvraag, en niet terug te draaien: het dossier
//   gaat dicht met een rij in `jeugdsluiting` (0053), in dezelfde transactie.
// - `jeugdzaaksluiting`: elke keer sluiten zonder besluit en elke keer heropenen is een rij; de laatste telt. `andere_zaak` is het zaaknummer van de zaak
//   die doorloopt; `zelfde_ouder` zegt of de aanvrager ook die zaak aanvroeg, want alleen dan staat het nummer in de bevestiging (R-040).
// - In beide is `kanaal` leeg als er niets uitgaat: de ouder is niet meer bevoegd (R-039), of het kind is overleden.
// - `gesloten_jeugddossier`: de ene plek die zegt of een dossier dicht is, na een besluit (R-046) of zonder. `lopende_termijnen` (0134) leest haar ook.
// - `beeindigde_jeugdaanvraag`: elke aanvraag waar geen besluit meer op komt: ingetrokken, doorgestuurd of nu gesloten. De tellingen voor de beheerder
//   (0117 en 0119) lezen haar in plaats van alleen de intrekkingen.
// - `jeugdbericht_voor_kennisgeving` (0050): zonder de berichten bij een kind dat is overleden. De kennisgever ziet niet waarom ze weg zijn.
// - `jeugdbericht`: twee nieuwe soorten, `doorgestuurd` en `zaak gesloten`, zonder datum voor de mail. Van de laatste kan er meer dan één zijn.
//
// De app-rol leest en voegt toe, en wijzigt niets. De vernietiger blijft bij Jeugd (R-046) buiten deze tabellen.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const TABELLEN = ['jeugddoorsturing', 'jeugdzaaksluiting'] as const;
const lijst = (waarden: readonly string[]) => waarden.map((w) => `'${w}'`).join(', ');

const SOORTEN = ['ontvangstbevestiging', 'besluit', 'aanvraag ingetrokken', 'reactie gevraagd', 'aanvulling gevraagd'];
const ERBIJ = ['doorgestuurd', 'zaak gesloten'];
const berichtchecks = (erbij: readonly string[], geldig = '') => [
  `alter table jeugdbericht drop constraint if exists jeugdbericht_soort_geldig`,
  `alter table jeugdbericht add constraint jeugdbericht_soort_geldig check (soort in (${lijst([...SOORTEN, ...erbij])})) ${geldig}`,
  `alter table jeugdbericht drop constraint if exists jeugdbericht_datum_klopt`,
  `alter table jeugdbericht add constraint jeugdbericht_datum_klopt
    check ((soort in (${lijst(['aanvraag ingetrokken', ...erbij])})) = (datum is null)) ${geldig}`,
];
const eenPerSoort = (vaker: readonly string[]) => [
  `drop index if exists jeugdbericht_een_per_soort`,
  `create unique index jeugdbericht_een_per_soort on jeugdbericht (aanvraag, soort) where soort not in (${lijst(vaker)})`,
];

// De view van 0050, met dezelfde rechten.
const VOOR_KENNISGEVING = (zonderOverleden: boolean) =>
  `create or replace view jeugdbericht_voor_kennisgeving with (security_barrier = true) as
    select b.id, b.aanvraag, b.persoon, b.soort, b.datum, b.toegankelijk_op,
      ouder.bsn as bsn_ouder, kind.id as jeugdige, kind.bsn as bsn_jeugdige, kind.geboortedatum,
      coalesce((select k.soort = 'geblokkeerd' from jeugdblokkade k
        where k.ouder = b.persoon and k.jeugdige = kind.id order by k.nummer desc limit 1), false) as geblokkeerd
    from jeugdbericht b
    join persoon ouder on ouder.id = b.persoon
    join jeugdbetrokkenheid t on t.aanvraag = b.aanvraag and t.rol = 'jeugdige'
    join persoon kind on kind.id = t.persoon
    where not exists (select 1 from jeugdkennisgeving g where g.bericht = b.id and g.uitkomst <> 'mislukt')${
      zonderOverleden
        ? `
      and not exists (select 1 from gesloten_jeugddossier d where d.aanvraag = b.aanvraag and d.reden = 'overleden')`
        : ''
    }`;

// Een gesloten dossier heeft geen lopende termijn. De rest van de functie blijft zoals 0134 haar maakte, met dezelfde rechten.
const inLopendeTermijnen = (van: string, naar: string) => `do $buiten$
  declare
    oud text := pg_get_functiondef('public.lopende_termijnen(text)'::regprocedure);
    nieuw text := replace(oud, 'from public.${van} s', 'from public.${naar} s');
  begin
    if nieuw <> oud then
      execute nieuw;
    elsif position('from public.${naar} s' in oud) = 0 then
      raise exception 'lopende_termijnen is anders dan verwacht';
    end if;
  end
  $buiten$`;

// De views van 0117 en 0119 blijven zoals ze waren, met dezelfde rechten; alleen welke aanvragen eraf vallen, verandert.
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
  end
  $buiten$`;

const OPDRACHTEN = [
  `create table if not exists jeugddoorsturing (
    aanvraag text not null references jeugdaanvraag (id),
    soort text not null,
    naar text not null,
    doorgestuurd_op date not null,
    reden text not null,
    kanaal text,
    actor text not null,
    tijdstip timestamptz not null,
    constraint jeugddoorsturing_pk primary key (aanvraag),
    constraint jeugddoorsturing_soort_geldig check (soort in ('andere gemeente', 'andere instantie')),
    constraint jeugddoorsturing_gevuld check (naar <> '' and reden <> ''),
    constraint jeugddoorsturing_kanaal_geldig check (kanaal in ('portaal', 'post')),
    constraint jeugddoorsturing_niet_in_de_toekomst check (doorgestuurd_op <= (tijdstip at time zone 'Europe/Amsterdam')::date)
  )`,
  `create table if not exists jeugdzaaksluiting (
    aanvraag text not null references jeugdaanvraag (id),
    volgnummer integer not null,
    handeling text not null,
    reden text,
    andere_zaak text,
    zelfde_ouder boolean,
    kanaal text,
    actor text not null,
    tijdstip timestamptz not null,
    constraint jeugdzaaksluiting_pk primary key (aanvraag, volgnummer),
    constraint jeugdzaaksluiting_om_en_om check (volgnummer >= 1 and handeling = case volgnummer % 2 when 1 then 'gesloten' else 'heropend' end),
    constraint jeugdzaaksluiting_past_bij_reden check (case
      when handeling = 'heropend' then num_nonnulls(reden, andere_zaak, zelfde_ouder, kanaal) = 0
      when reden = 'dubbel' then num_nulls(andere_zaak, zelfde_ouder) = 0
      when reden = 'overleden' then num_nonnulls(andere_zaak, zelfde_ouder, kanaal) = 0
      else false end),
    constraint jeugdzaaksluiting_kanaal_geldig check (kanaal in ('portaal', 'post'))
  )`,
  `create or replace view gesloten_jeugddossier with (security_barrier = true) as
    select s.aanvraag, null::text as reden, s.tijdstip as gesloten_op, s.retouren_gezien from jeugdsluiting s
    union all
    select z.aanvraag, z.reden, z.tijdstip, 0 from jeugdzaaksluiting z
    where z.handeling = 'gesloten'
      and not exists (select 1 from jeugdzaaksluiting l where l.aanvraag = z.aanvraag and l.volgnummer > z.volgnummer)`,
  `create or replace view beeindigde_jeugdaanvraag with (security_barrier = true) as
    select i.aanvraag from jeugdintrekking i
    union
    select d.aanvraag from jeugddoorsturing d
    union
    select g.aanvraag from gesloten_jeugddossier g where g.reden is not null`,
  inTellingen('jeugdintrekking', 'beeindigde_jeugdaanvraag'),
  inLopendeTermijnen('jeugdsluiting', 'gesloten_jeugddossier'),
  VOOR_KENNISGEVING(true),
  ...berichtchecks(ERBIJ),
  ...eenPerSoort(['reactie gevraagd', 'zaak gesloten']),
  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select, insert on ${TABELLEN.join(', ')} to %I', 'app_' || gemeente);
     execute format('grant select on gesloten_jeugddossier to %I', 'app_' || gemeente);
     execute format('grant select (aanvraag) on gesloten_jeugddossier to %I', 'teambeheer_' || gemeente);
   end
   $$`,
];

// Terug kan alleen zolang er niets is doorgestuurd of gesloten: dat zou anders stil verdwijnen, en de zaak weer openstaan. Een bericht blijft staan: de
// checks gelden daarna alleen voor nieuwe rijen (`not valid`), zoals in 0135. Is de migratie al terug, dan gebeurt er niets.
const TERUG = [
  `do $$
   declare
     gevuld boolean;
   begin
     if to_regclass('public.jeugddoorsturing') is not null and to_regclass('public.jeugdzaaksluiting') is not null then
       execute 'select exists (select 1 from jeugddoorsturing) or exists (select 1 from jeugdzaaksluiting)' into gevuld;
       if gevuld then
         raise exception 'er is een aanvraag jeugdhulp doorgestuurd of een Jeugdzaak gesloten; de tabellen gaan niet weg';
       end if;
     end if;
   end
   $$`,
  VOOR_KENNISGEVING(false),
  inLopendeTermijnen('gesloten_jeugddossier', 'jeugdsluiting'),
  inTellingen('beeindigde_jeugdaanvraag', 'jeugdintrekking'),
  `drop view if exists beeindigde_jeugdaanvraag`,
  `drop view if exists gesloten_jeugddossier`,
  `drop table if exists jeugdzaaksluiting`,
  `drop table if exists jeugddoorsturing`,
  ...berichtchecks([], 'not valid'),
  ...eenPerSoort(['reactie gevraagd', ...ERBIJ]),
];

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
