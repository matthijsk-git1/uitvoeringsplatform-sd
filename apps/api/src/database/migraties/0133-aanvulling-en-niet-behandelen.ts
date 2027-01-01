import { type Kysely, sql } from 'kysely';

// Aanvulling vragen en niet behandelen bij de Wmo (R-090 in docs/context/wmo-aanvraag/regels.md; ADR-0055).
//
// - `aanvulverzoek`: welke stukken er ontbreken, in de woorden van de consulent, tot en met welke dag de cliënt ze kan geven, en hoe de vraag hem
//   bereikte. Hoogstens één per aanvraag. De beslistermijn staat stil zolang de gemeente wacht (B-007 art. 4:15 lid 1 onder a).
// - `aanvulontvangst`: op welke dag en hoe een stuk binnenkwam; hoogstens één keer per stuk. `stuk` is de plek in `stukken`, vanaf 1.
// - `bericht`: een nieuwe soort `aanvulling gevraagd`. `reactie_tot` is ook daar de laatste dag, voor de kennisgeving (art. 2:10 lid 2).
// - `conceptbeschikking` en `beschikking`: een derde uitkomst, `niet behandelen` (art. 4:5). Ze heeft geen gegevens van een afwijzing of een toekenning.
//
// De app-rol leest en voegt toe, en wijzigt niets. De vernietiger verwijdert ze met de zaak.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const NIEUWE_TABELLEN = ['aanvulverzoek', 'aanvulontvangst'] as const;
const LEEG_BIJ_EEN_AFWIJZING =
  'num_nonnulls(ingangsdatum, einddatum, omvang_volume, omvang_eenheid, omvang_frequentie) = 0 and not niet_via_berichtenverkeer';
const LEEG_BIJ_EEN_TOEKENNING =
  'num_nonnulls(afwijzingsgronden, gevraagd, gevraagd_op, steunt_op_afwijkende_gegevens, opvang) = 0';
const SOORTEN = [
  'ontvangstbevestiging',
  'voorkeur opnieuw instellen',
  'verslag',
  'ontvangstbevestiging aanvraag',
  'beschikking',
  'aanvraag ingetrokken',
  'reactie gevraagd',
];
const lijst = (waarden: readonly string[]) => waarden.map((w) => `'${w}'`).join(', ');

/** De checks van 0129 en 0130, met of zonder wat deze migratie erbij zet. */
const checks = (metAanvulling: boolean, erbij = '') => {
  const metDag = lijst(['reactie gevraagd', ...(metAanvulling ? ['aanvulling gevraagd'] : [])]);
  return [
    `alter table conceptbeschikking drop constraint if exists conceptbeschikking_past_bij_uitkomst`,
    `alter table conceptbeschikking add constraint conceptbeschikking_past_bij_uitkomst check (case uitkomst
      when 'toekenning' then ${LEEG_BIJ_EEN_TOEKENNING}
      ${metAanvulling ? `when 'niet behandelen' then ${LEEG_BIJ_EEN_TOEKENNING} and ${LEEG_BIJ_EEN_AFWIJZING}` : ''}
      when 'afwijzing' then
        num_nulls(afwijzingsgronden, gevraagd_op, opvang) = 0
        and afwijzingsgronden <@ array['eigen mogelijkheden', 'andere wet', 'andere gemeente', 'werkt niet mee']
        and not (opvang and 'andere gemeente' = any(afwijzingsgronden))
        and ('werkt niet mee' = any(afwijzingsgronden) or (gevraagd is null and cardinality(gevraagd_op) = 0))
        and ${LEEG_BIJ_EEN_AFWIJZING}
      else false end)`,
    `alter table beschikking drop constraint if exists beschikking_uitkomst_als_in_de_tekst`,
    `alter table beschikking add constraint beschikking_uitkomst_als_in_de_tekst check (case uitkomst
      when 'toekenning' then coalesce(inhoud ->> 'uitkomst', '') not in ('afwijzing', 'niet behandelen')
      when 'afwijzing' then coalesce(inhoud ->> 'uitkomst', '') = 'afwijzing'
      ${metAanvulling ? `when 'niet behandelen' then coalesce(inhoud ->> 'uitkomst', '') = 'niet behandelen'` : ''}
      else false end)`,
    `alter table bericht drop constraint if exists bericht_soort_geldig`,
    `alter table bericht add constraint bericht_soort_geldig
      check (soort in (${lijst([...SOORTEN, ...(metAanvulling ? ['aanvulling gevraagd'] : [])])})) ${erbij}`,
    `alter table bericht drop constraint if exists bericht_reactie_bij_soort`,
    `alter table bericht add constraint bericht_reactie_bij_soort check (
      (soort in (${metDag}) and reactie_tot is not null and melding is not null)
      or (soort not in (${metDag}) and reactie_tot is null)) ${erbij}`,
  ];
};

const OPDRACHTEN = [
  `create table if not exists aanvulverzoek (
    aanvraag text not null references aanvraag (id),
    stukken text[] not null,
    gevraagd_op date not null,
    uiterlijk date not null,
    kanaal text not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint aanvulverzoek_pk primary key (aanvraag),
    constraint aanvulverzoek_stukken_gevuld check (cardinality(stukken) between 1 and 10 and array_position(stukken, null) is null
      and array_position(stukken, '') is null),
    constraint aanvulverzoek_kanaal_geldig check (kanaal in ('portaal', 'post')),
    constraint aanvulverzoek_dag_van_vragen check (gevraagd_op = (tijdstip at time zone 'Europe/Amsterdam')::date),
    constraint aanvulverzoek_tijd_om_aan_te_vullen check (uiterlijk > gevraagd_op)
  )`,
  `create table if not exists aanvulontvangst (
    aanvraag text not null references aanvulverzoek (aanvraag),
    stuk integer not null,
    ontvangen_op date not null,
    weg text not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint aanvulontvangst_pk primary key (aanvraag, stuk),
    constraint aanvulontvangst_stuk_geldig check (stuk between 1 and 10),
    constraint aanvulontvangst_weg_geldig check (weg in ('brief', 'e-mail', 'telefoon', 'balie')),
    constraint aanvulontvangst_niet_in_de_toekomst check (ontvangen_op <= (tijdstip at time zone 'Europe/Amsterdam')::date)
  )`,
  ...checks(true),
  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select, insert on ${NIEUWE_TABELLEN.join(', ')} to %I', 'app_' || gemeente);
     execute format('grant delete on ${NIEUWE_TABELLEN.join(', ')} to %I', 'vernietiger_' || gemeente);
     ${NIEUWE_TABELLEN.map((t) => `execute format('grant select (aanvraag) on ${t} to %I', 'vernietiger_' || gemeente);`).join('\n     ')}
   end
   $$`,
] as const;

// Terug kan alleen zolang er niets is gevraagd: dat zou anders stil verdwijnen, en de beslistermijn zou weer korter zijn. Zonder vraag is er ook geen
// besluit `niet behandelen`. Een bericht blijft staan: de check geldt daarna alleen voor nieuwe rijen (`not valid`), zoals in 0130.
const TERUG = [
  `do $$
   declare
     gevuld boolean;
   begin
     if to_regclass('public.aanvulverzoek') is not null then
       execute 'select exists (select 1 from aanvulverzoek)' into gevuld;
       if gevuld then
         raise exception 'er is om een aanvulling gevraagd; de tabellen gaan niet weg';
       end if;
     end if;
   end
   $$`,
  `drop table if exists aanvulontvangst`,
  `drop table if exists aanvulverzoek`,
  ...checks(false, 'not valid'),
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
