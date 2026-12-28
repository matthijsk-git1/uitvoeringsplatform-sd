import { type Kysely, sql } from 'kysely';

// Beoordelen bij Inkomen (R-060, R-063 en R-064 in docs/context/inkomen/regels.md; ADR-0047 en ADR-0048).
//
// - `inkomensraadsbesluit`: wat de consulent uit het besluit van de Raad voor Rechtsbijstand overneemt, bij het feit met de eigen bijdrage. Het bedrag
//   staat alleen in het feit. Wat de rechtszaak is, staat nergens.
// - `inkomensmelding`: de inwoner meldde zich eerder dan de aanvraag; het hoogste volgnummer geldt.
// - `inkomensbeoordeling`: elke keer opslaan is een nieuwe versie; het hoogste nummer geldt. De volgorde van de vragen bewaakt ook de database.
// - `inkomensfeit.over_drie_maanden`: een inkomen dat sterk wisselt, is het gemiddelde van drie maanden (R-065).
// - `parameter`: een naam erbij, `aanvraagtermijn`: tot hoeveel maanden na het ontstaan van de kosten een aanvraag op tijd is. Beleid van de gemeente.
// - Alleen `inkomen_<gemeente>` leest en voegt toe; niemand wijzigt of verwijdert.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const SOORTEN = `
    ('norm alleenstaande', 'landelijk', 'centen'),
    ('vermogensgrens alleenstaande', 'landelijk', 'centen'),
    ('drempelbedrag', 'landelijk', 'centen'),
    ('vrijgesteld percentage', 'gemeente', 'honderdste procent'),
    ('draagkrachtpercentage', 'gemeente', 'honderdste procent'),
    ('draagkrachtperiode', 'gemeente', 'maanden'),
    ('drempelbedrag toepassen', 'gemeente', 'ja of nee'),
    ('eigen drempelbedrag', 'gemeente', 'centen')`;

const parametersoorten = (soorten: string) => [
  `alter table parameter drop constraint if exists parameter_soort_geldig`,
  `alter table parameter add constraint parameter_soort_geldig check ((naam, niveau, eenheid) in (${soorten}))`,
];

const antwoord = (vraag: string) => `
    ${vraag} text,
    ${vraag}_toelichting text not null,
    constraint inkomensbeoordeling_${vraag}_geldig check (${vraag} in ('ja', 'nee')),
    constraint inkomensbeoordeling_${vraag}_toelichting_geldig
      check (length(${vraag}_toelichting) <= 4000 and (${vraag} is distinct from 'nee' or btrim(${vraag}_toelichting) <> ''))`;

const STAPPEN_UP = [
  `alter table inkomensfeit add column if not exists over_drie_maanden boolean not null default false`,
  `alter table inkomensfeit drop constraint if exists inkomensfeit_over_drie_maanden_geldig`,
  `alter table inkomensfeit add constraint inkomensfeit_over_drie_maanden_geldig check (soort = 'inkomen' or not over_drie_maanden)`,
  ...parametersoorten(`${SOORTEN},
    ('aanvraagtermijn', 'gemeente', 'maanden')`),
  `create table if not exists inkomensraadsbesluit (
    aanvraag text not null,
    volgnummer integer not null,
    soort text not null default 'eigen bijdrage',
    datum date not null,
    kenmerk text not null,
    toevoeging text not null,
    verlaging boolean not null,
    ontvangen_door_advocaat date,
    constraint inkomensraadsbesluit_pkey primary key (aanvraag, volgnummer),
    constraint inkomensraadsbesluit_bij_de_eigen_bijdrage
      foreign key (aanvraag, volgnummer, soort) references inkomensfeit (aanvraag, volgnummer, soort),
    constraint inkomensraadsbesluit_soort_geldig check (soort = 'eigen bijdrage'),
    constraint inkomensraadsbesluit_kenmerk_geldig check (btrim(kenmerk) <> '' and length(kenmerk) <= 40),
    constraint inkomensraadsbesluit_toevoeging_geldig check (toevoeging in ('gewone toevoeging', 'eenvoudig rechtskundig advies')),
    constraint inkomensraadsbesluit_ontvangen_geldig check (ontvangen_door_advocaat >= datum)
  )`,
  `create table if not exists inkomensmelding (
    aanvraag text not null references inkomensaanvraag (id),
    volgnummer integer not null,
    gemeld_op date not null,
    reden text not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint inkomensmelding_pkey primary key (aanvraag, volgnummer),
    constraint inkomensmelding_volgnummer_geldig check (volgnummer >= 1),
    constraint inkomensmelding_reden_geldig check (btrim(reden) <> '' and length(reden) <= 500)
  )`,
  `create table if not exists inkomensbeoordeling (
    aanvraag text not null references inkomensaanvraag (id),
    versie integer not null,${antwoord('kosten')},${antwoord('noodzaak')},${antwoord('omstandigheden')},${antwoord('uitzondering')},
    actor text not null,
    tijdstip timestamptz not null,
    constraint inkomensbeoordeling_pkey primary key (aanvraag, versie),
    constraint inkomensbeoordeling_versie_geldig check (versie >= 1),
    constraint inkomensbeoordeling_volgorde_geldig check (
      (noodzaak is null or kosten is not distinct from 'ja') and (omstandigheden is null or noodzaak is not distinct from 'ja')),
    constraint inkomensbeoordeling_uitzondering_met_toelichting check (uitzondering is null or btrim(uitzondering_toelichting) <> '')
  )`,
  `do $$
   begin
     execute format('grant select, insert on inkomensraadsbesluit, inkomensmelding, inkomensbeoordeling to %I',
       'inkomen_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
] as const;

const STAPPEN_DOWN = [
  `do $$
   begin
     if exists (select 1 from parameter where naam = 'aanvraagtermijn') then
       raise exception 'er is een aanvraagtermijn ingesteld, en een parameter gaat niet weg (ADR-0048)';
     end if;
     if exists (select 1 from inkomensfeit f where (to_jsonb(f) ->> 'over_drie_maanden')::boolean) then
       raise exception 'er is een inkomen over drie maanden vastgelegd; de kolom gaat niet weg (ADR-0047)';
     end if;
     if to_regclass('public.inkomensbeoordeling') is not null then
       if exists (select 1 from inkomensbeoordeling) or exists (select 1 from inkomensraadsbesluit)
         or exists (select 1 from inkomensmelding) then
         raise exception 'er zijn beoordelingen van bijzondere bijstand; de tabellen gaan niet weg (ADR-0047)';
       end if;
     end if;
   end
   $$`,
  `drop table if exists inkomensbeoordeling, inkomensmelding, inkomensraadsbesluit`,
  ...parametersoorten(SOORTEN),
  `alter table inkomensfeit drop constraint if exists inkomensfeit_over_drie_maanden_geldig`,
  `alter table inkomensfeit drop column if exists over_drie_maanden`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

// Terug kan alleen zonder beoordelingen en zonder ingestelde aanvraagtermijn. De vorige versie van de code leest de extra kolom niet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
}
