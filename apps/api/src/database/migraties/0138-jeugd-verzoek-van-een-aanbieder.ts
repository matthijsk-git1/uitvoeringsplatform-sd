import { type Kysely, sql } from 'kysely';

// Een verzoek om toewijzing van een aanbieder ontvangen, en een Jeugdzaak zonder aanvrager (R-110 tot en met R-114 in docs/context/jeugd/regels.md;
// ADR-0058, ADR-0043 aanvulling 2027-01-02).
//
// - `jeugdontvangenbericht`: elk bericht van een aanbieder, zoals het binnenkwam; van een afgekeurd bericht niet de inhoud. De verzender voegt toe en leest de inhoud niet terug; de app-rol leest.
//   Hetzelfde bericht (afzender, identificatie en dagtekening) staat er hoogstens één keer.
// - `jeugdverzoek`: één rij per gevraagd product, met de zaak of met de reden waarom er geen zaak is.
// - `jeugdaanvraag`: ook de weg `verwijzing`. Dan is er geen hulpvraag, geen instemming en, bewaakt door een trigger, geen aanvrager.
//   `jeugdhulp-overig` is voor een gevraagd product dat de gemeente niet kent; een ouder kan het niet aanvragen.
// - `jeugdverwijzingstoets`: de antwoorden over de verwijzing en het contract, bij een versie van de beoordeling. De woonplaats staat in `jeugdwoonplaats`.
// - `jeugdgezagsvraag` en `jeugdgezagsdrager`: wat de bron zei over wie het gezag heeft, als er geen aanvrager is. Bewijs, geen toegang.
// - `jeugdbriefopening`: welke ouder zijn brief met het besluit kreeg, en met welk antwoord van de bron.
// - `jeugdaanbiedertoewijzing` en `jeugdbesluitconcept`: wie er als gezagsdrager in de JW301 gaat, en de referentie van de aanbieder.
// - `jeugduitgaandbericht`: ook het retourbericht (JW316) op een ontvangen bericht. De verzender maakt alleen die; een toewijzing kan hij niet
//   noemen, want op die kolom heeft hij geen recht.
// - `nagebootst_verzoekbericht`: wat de nagebootste aanbieder stuurde en nog niet is opgehaald. Alleen de beheerrol schrijft. Vervalt met de nabootsing.
// - `lopende_termijnen`: zonder verwijzingen, want daar telt de antwoordtermijn (R-112) en niet de beslistermijn.
//
// Alles is alleen toevoegen. Herhaalbaar en zonder eigen transactie (LES-0014).

const EENHEDEN = `'minuut', 'uur', 'etmaal', 'dagdeel', 'stuks (output)', 'euro', 'stuks (inspanning)'`;
const FREQUENTIES = `'per dag', 'per week', 'per maand', 'totaal'`;
const GEZAG = `'eenhoofdig ouderlijk gezag', 'gezamenlijk ouderlijk gezag', 'gezamenlijk gezag', 'voogdij', 'niet te bepalen', 'tijdelijk geen gezag'`;

const check = (tabel: string, naam: string, voorwaarde: string) => [
  `alter table ${tabel} drop constraint if exists ${tabel}_${naam}`,
  `alter table ${tabel} add constraint ${tabel}_${naam} check (${voorwaarde})`,
];

const NIET_AANGENOMEN = `not exists (select 1 from jeugdverzendpoging p where p.bericht = b.id and p.uitkomst = 'aangenomen')`;
const NIET_INGETROKKEN = `not exists (select 1 from jeugdtaakafsluiting s where s.ingetrokken_bericht = b.id)`;

/** De view van 0071. Zonder ouder (een retourbericht, of een toewijzing zonder gezagsdrager) is er geen gezag te toetsen. */
const teVerzenden = (
  metVerwijzing: boolean,
) => `create or replace view jeugdbericht_te_verzenden with (security_barrier = true) as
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
    ${
      metVerwijzing
        ? `left join jeugdaanbiedertoewijzing t on t.id = b.toewijzing
    left join jeugdbetrokkenheid o on o.aanvraag = t.aanvraag and o.rol = 'aanvrager'
    left join persoon ouder on ouder.id = coalesce(t.gezagsdrager, o.persoon)
    left join jeugdbetrokkenheid j on j.aanvraag = t.aanvraag and j.rol = 'jeugdige'
    left join persoon kind on kind.id = j.persoon`
        : `join jeugdaanbiedertoewijzing t on t.id = b.toewijzing
    join jeugdbetrokkenheid o on o.aanvraag = t.aanvraag and o.rol = 'aanvrager'
    join persoon ouder on ouder.id = o.persoon
    join jeugdbetrokkenheid j on j.aanvraag = t.aanvraag and j.rol = 'jeugdige'
    join persoon kind on kind.id = j.persoon`
    }
    where ${NIET_AANGENOMEN} and ${NIET_INGETROKKEN}`;

// De rest van de functie blijft zoals 0136 haar achterliet, met dezelfde rechten.
const OPEN = 'from public.gesloten_jeugddossier s where s.aanvraag = a.id)';
const ALLEEN_PORTAAL = `${OPEN} and a.weg = 'portaal'`;
const inLopendeTermijnen = (terug: boolean) => `do $buiten$
  declare
    oud text := pg_get_functiondef('public.lopende_termijnen(text)'::regprocedure);
    gewoon text := $x$${OPEN}$x$;
    alleen_portaal text := $x$${ALLEEN_PORTAAL}$x$;
  begin
    if position(gewoon in oud) = 0 then raise exception 'lopende_termijnen is anders dan verwacht'; end if;
    oud := replace(oud, alleen_portaal, gewoon);
    execute ${terug ? 'oud' : 'replace(oud, gewoon, alleen_portaal)'};
  end
  $buiten$`;

const OPDRACHTEN = [
  // De zaak.
  `alter table jeugdaanvraag alter column hulpvraag drop not null`,
  ...check('jeugdaanvraag', 'weg_geldig', `weg in ('portaal', 'verwijzing')`),
  ...check('jeugdaanvraag', 'voorziening_geldig', `voorziening in ('jeugdhulp-ambulant', 'jeugdhulp-overig')`),
  ...check(
    'jeugdaanvraag',
    'past_bij_weg',
    `case weg when 'portaal' then hulpvraag is not null and voorziening <> 'jeugdhulp-overig'
      when 'verwijzing' then num_nonnulls(hulpvraag, instemming_portaal_op, inzending) = 0 else true end`,
  ),
  `create or replace function jeugdaanvrager_alleen_bij_portaal() returns trigger
   language plpgsql
   set search_path = pg_catalog, public
   as $$
   begin
     if new.rol = 'aanvrager' and (select a.weg from jeugdaanvraag a where a.id = new.aanvraag) <> 'portaal' then
       raise exception 'een Jeugdzaak die niet uit het portaal komt, heeft geen aanvrager (R-111)';
     end if;
     return new;
   end
   $$`,
  `drop trigger if exists jeugdbetrokkenheid_aanvrager on jeugdbetrokkenheid`,
  `create trigger jeugdbetrokkenheid_aanvrager before insert or update on jeugdbetrokkenheid
    for each row execute function jeugdaanvrager_alleen_bij_portaal()`,

  // Wat de aanbieder stuurde.
  `create table if not exists jeugdontvangenbericht (
    id text primary key,
    soort text not null,
    afzender text not null,
    identificatie text not null,
    dagtekening date not null,
    inhoud text,
    uitkomst text not null,
    retourcodes text[] not null default '{}',
    ontvangen_op timestamptz not null,
    constraint jeugdontvangenbericht_soort_geldig check (soort in ('JW315')),
    constraint jeugdontvangenbericht_afzender_geldig check (afzender ~ '^[0-9]{8}$'),
    constraint jeugdontvangenbericht_identificatie_geldig check (char_length(identificatie) between 1 and 12),
    constraint jeugdontvangenbericht_eenmalig unique (afzender, identificatie, dagtekening),
    constraint jeugdontvangenbericht_uitkomst_geldig check (uitkomst in ('goedgekeurd', 'afgekeurd')),
    constraint jeugdontvangenbericht_codes_bij_uitkomst check ((uitkomst = 'afgekeurd') = (cardinality(retourcodes) > 0)),
    constraint jeugdontvangenbericht_inhoud_bij_uitkomst check ((uitkomst = 'goedgekeurd') = (inhoud is not null)),
    constraint jeugdontvangenbericht_inhoud_begrensd check (octet_length(inhoud) between 1 and 1000000)
  )`,
  `create table if not exists jeugdverzoek (
    id text primary key,
    bericht text not null references jeugdontvangenbericht (id),
    volgnummer integer not null,
    aanvraag text references jeugdaanvraag (id),
    reden_zonder_zaak text,
    aanbieder text not null references aanbieder (id),
    referentie text not null,
    gezagsdrager_bekend boolean,
    verwijzer_type text not null,
    verwijzer_naam text,
    verwijzer_code text,
    categorie text,
    code text,
    ingangsdatum date not null,
    einddatum date,
    omvang_volume integer,
    omvang_eenheid text,
    omvang_frequentie text,
    budget integer,
    commentaar text,
    verwerkt_op timestamptz not null,
    constraint jeugdverzoek_een_per_product unique (bericht, volgnummer),
    constraint jeugdverzoek_een_per_zaak unique (aanvraag),
    constraint jeugdverzoek_zaak_of_reden check ((aanvraag is null) = (reden_zonder_zaak is not null)),
    constraint jeugdverzoek_reden_geldig check (reden_zonder_zaak in ('kind onbekend', 'geen jeugdteam')),
    constraint jeugdverzoek_verwijzer_geldig check (verwijzer_type in ('gemeente', 'huisarts', 'jeugdarts', 'gecertificeerde instelling',
      'medisch specialist', 'geen verwijzer', 'rechter of justitie')),
    constraint jeugdverzoek_omvang_heel check (num_nonnulls(omvang_volume, omvang_eenheid, omvang_frequentie) in (0, 3)),
    constraint jeugdverzoek_eenheid_geldig check (omvang_eenheid in (${EENHEDEN})),
    constraint jeugdverzoek_frequentie_geldig check (omvang_frequentie in (${FREQUENTIES}))
  )`,
  `create table if not exists nagebootst_verzoekbericht (
    id text primary key default gen_random_uuid()::text,
    inhoud text not null,
    verstuurd_op timestamptz not null default now()
  )`,

  // De toets, het gezag en de brieven.
  `create table if not exists jeugdverwijzingstoets (
    aanvraag text not null,
    versie integer not null,
    verwijzing boolean,
    verwijzing_toelichting text,
    contract boolean,
    contract_toelichting text,
    woonplaats_toelichting text,
    constraint jeugdverwijzingstoets_pkey primary key (aanvraag, versie),
    constraint jeugdverwijzingstoets_beoordeling foreign key (aanvraag, versie) references jeugdbeoordeling (aanvraag, versie)
  )`,
  `create table if not exists jeugdgezagsvraag (
    id text primary key,
    nummer bigint generated always as identity,
    aanvraag text not null references jeugdaanvraag (id),
    handeling text not null,
    bron text not null,
    antwoord text not null,
    in_onderzoek boolean not null,
    uitkomst text not null,
    tijdstip timestamptz not null,
    constraint jeugdgezagsvraag_handeling_geldig check (handeling in ('gezag opvragen', 'vaststellen', 'brief openen')),
    constraint jeugdgezagsvraag_bron_gevuld check (btrim(bron) <> ''),
    constraint jeugdgezagsvraag_antwoord_geldig check (antwoord in (${GEZAG}, 'bron niet bereikbaar')),
    constraint jeugdgezagsvraag_uitkomst_geldig check (case uitkomst
      when 'vastgesteld' then not in_onderzoek and antwoord in ('eenhoofdig ouderlijk gezag', 'gezamenlijk ouderlijk gezag')
      when 'niet vastgesteld' then antwoord <> 'bron niet bereikbaar'
      when 'bron niet bereikbaar' then antwoord = 'bron niet bereikbaar'
      else false end)
  )`,
  `create index if not exists jeugdgezagsvraag_aanvraag on jeugdgezagsvraag (aanvraag, nummer)`,
  `create table if not exists jeugdgezagsdrager (
    vraag text not null references jeugdgezagsvraag (id),
    ouder text not null references persoon (id),
    constraint jeugdgezagsdrager_pkey primary key (vraag, ouder)
  )`,
  `create index if not exists jeugdgezagsdrager_ouder on jeugdgezagsdrager (ouder)`,
  `create table if not exists jeugdbriefopening (
    vraag text not null,
    ouder text not null,
    aanvraag text not null references jeugdbesluit (aanvraag),
    actor text not null,
    tijdstip timestamptz not null,
    constraint jeugdbriefopening_pkey primary key (vraag, ouder),
    constraint jeugdbriefopening_gezagsdrager foreign key (vraag, ouder) references jeugdgezagsdrager (vraag, ouder)
  )`,
  `create index if not exists jeugdbriefopening_aanvraag on jeugdbriefopening (aanvraag)`,
  `alter table jeugdbesluitconcept add column if not exists gezagsdrager text references persoon (id)`,
  ...check('jeugdbesluitconcept', 'gezagsdrager_bij_toekenning', `gezagsdrager is null or uitkomst = 'toekenning'`),
  `alter table jeugdaanbiedertoewijzing add column if not exists referentie_aanbieder text`,
  `alter table jeugdaanbiedertoewijzing add column if not exists gezagsdrager text references persoon (id)`,

  // Het retourbericht in de wachtrij.
  `alter table jeugduitgaandbericht alter column toewijzing drop not null`,
  `alter table jeugduitgaandbericht add column if not exists ontvangen text references jeugdontvangenbericht (id)`,
  ...check(
    'jeugduitgaandbericht',
    'aanleiding_geldig',
    `aanleiding in ('bekendmaking', 'opnieuw versturen', 'bericht ontvangen')`,
  ),
  ...check(
    'jeugduitgaandbericht',
    'past_bij_aanleiding',
    `case aanleiding when 'bericht ontvangen' then toewijzing is null and ontvangen is not null
      else toewijzing is not null and ontvangen is null end`,
  ),
  `create unique index if not exists jeugduitgaandbericht_een_retour on jeugduitgaandbericht (ontvangen) where ontvangen is not null`,
  teVerzenden(true),
  inLopendeTermijnen(false),

  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
     app text := 'app_' || gemeente;
     verzender text := 'ketenverzender_' || gemeente;
   begin
     execute format('grant select on jeugdontvangenbericht to %I', app);
     execute format('grant select, insert on jeugdverzoek, jeugdverwijzingstoets, jeugdgezagsvraag, jeugdgezagsdrager, jeugdbriefopening to %I', app);
     execute format('grant select (ontvangen) on jeugduitgaandbericht to %I', app);
     execute format('grant select (ouder) on jeugdgezagsdrager to %I', 'vernietiger_' || gemeente);
     execute format('grant select (gezagsdrager) on jeugdbesluitconcept, jeugdaanbiedertoewijzing to %I', 'vernietiger_' || gemeente);

     execute format('grant insert on jeugdontvangenbericht to %I', verzender);
     execute format('grant select (id, afzender, identificatie, dagtekening) on jeugdontvangenbericht to %I', verzender);
     execute format('grant insert (id, ontvangen, identificatie, dagtekening, aanleiding, inhoud, gemaakt_op) on jeugduitgaandbericht to %I', verzender);
     execute format('grant select (ontvangen) on jeugduitgaandbericht to %I', verzender);
     execute format('grant usage on sequence jeugdberichtidentificatie_reeks to %I', verzender);
     execute format('grant select (gemeentecode) on gemeente_instelling to %I', verzender);
     execute format('grant select (id, agb_code) on aanbieder to %I', verzender);
     execute format('grant select, delete on nagebootst_verzoekbericht to %I', verzender);
   end
   $$`,
] as const;

// Een ontvangen verzoek is bewijs van wat de aanbieder vroeg: terug kan alleen zolang er geen is.
const TERUG = [
  `do $$
   declare
     verzender text := 'ketenverzender_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     if to_regclass('public.jeugdontvangenbericht') is not null then
       if exists (select 1 from jeugdontvangenbericht) then
         raise exception 'er zijn berichten van aanbieders ontvangen; de tabellen gaan niet weg (ADR-0058)';
       end if;
       execute format('revoke insert (id, ontvangen, identificatie, dagtekening, aanleiding, inhoud, gemaakt_op) on jeugduitgaandbericht from %I', verzender);
     end if;
     if exists (select 1 from jeugdaanvraag where weg <> 'portaal') then
       raise exception 'er zijn Jeugdzaken zonder aanvrager; de migratie gaat niet terug (ADR-0058)';
     end if;
     execute format('revoke usage on sequence jeugdberichtidentificatie_reeks from %I', verzender);
   end
   $$`,
  inLopendeTermijnen(true),
  teVerzenden(false),
  `drop index if exists jeugduitgaandbericht_een_retour`,
  `alter table jeugduitgaandbericht drop constraint if exists jeugduitgaandbericht_past_bij_aanleiding`,
  ...check('jeugduitgaandbericht', 'aanleiding_geldig', `aanleiding in ('bekendmaking', 'opnieuw versturen')`),
  `alter table jeugduitgaandbericht drop column if exists ontvangen`,
  `alter table jeugduitgaandbericht alter column toewijzing set not null`,
  `alter table jeugdaanbiedertoewijzing drop column if exists gezagsdrager`,
  `alter table jeugdaanbiedertoewijzing drop column if exists referentie_aanbieder`,
  `alter table jeugdbesluitconcept drop column if exists gezagsdrager`,
  ...[
    'jeugdbriefopening',
    'jeugdgezagsdrager',
    'jeugdgezagsvraag',
    'jeugdverwijzingstoets',
    'nagebootst_verzoekbericht',
    'jeugdverzoek',
    'jeugdontvangenbericht',
  ].map((tabel) => `drop table if exists ${tabel}`),
  `drop trigger if exists jeugdbetrokkenheid_aanvrager on jeugdbetrokkenheid`,
  `drop function if exists jeugdaanvrager_alleen_bij_portaal()`,
  `alter table jeugdaanvraag drop constraint if exists jeugdaanvraag_past_bij_weg`,
  ...check('jeugdaanvraag', 'voorziening_geldig', `voorziening in ('jeugdhulp-ambulant')`),
  ...check('jeugdaanvraag', 'weg_geldig', `weg in ('portaal')`),
  `alter table jeugdaanvraag alter column hulpvraag set not null`,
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
