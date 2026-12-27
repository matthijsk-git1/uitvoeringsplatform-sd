import { type Kysely, sql } from 'kysely';

// Wat de gemeente na een toekenning hoort (R-070 in docs/context/inkomen/regels.md; ADR-0047, optie 3A en de aanvulling van 2026-12-26).
//
// - `inkomensfeit` krijgt twee soorten erbij: `teruggave`, met wie betaalde en welk stuk dat laat zien, en `toevoeging ingetrokken`, met de reden. Een
//   correctie naar nul zegt dat de teruggave er niet was.
// - `inkomensafhandeling`: hoogstens één per feit. De taak die uit het feit volgt, staat nergens (ADR-0029); een mens schrijft op wat hij ermee deed.
// - Alleen `inkomen_<gemeente>` leest en voegt toe; niemand wijzigt of verwijdert.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const waarde = (soorten: string, geen: string) => [
  `alter table inkomensfeit drop constraint if exists inkomensfeit_waarde_geldig`,
  `alter table inkomensfeit add constraint inkomensfeit_waarde_geldig check (coalesce(case soort
      when 'eigen bijdrage' then bedrag >= 0 and getoonde_grens is null and leefvorm is null${geen}
      when 'inkomen' then bedrag >= 0 and getoonde_grens is null and leefvorm is null${geen}
      when 'vermogen' then getoonde_grens >= 0 and coalesce(bedrag > getoonde_grens, true) and leefvorm is null${geen}
      when 'leefvorm' then leefvorm in ('alleen', 'met partner', 'met kind', 'met anderen')
        and bedrag is null and getoonde_grens is null${geen}
      ${soorten}
      end, false))`,
];

const STAPPEN_UP = [
  ...['betaald_door', 'stuk', 'intrekkingsreden'].map(
    (kolom) => `alter table inkomensfeit add column if not exists ${kolom} text`,
  ),
  ...waarde(
    `when 'teruggave' then (bedrag > 0 or (bedrag = 0 and vervangt is not null)) and betaald_door in ('Raad', 'advocaat')
        and btrim(stuk) <> '' and length(stuk) <= 500 and herkomst = 'medewerker'
        and getoonde_grens is null and leefvorm is null and intrekkingsreden is null
      when 'toevoeging ingetrokken' then intrekkingsreden in ('geldelijk resultaat van de zaak', 'onjuiste gegevens',
          'eigen bijdrage niet betaald', 'ander inkomen in het peiljaar') and herkomst = 'medewerker'
        and bedrag is null and getoonde_grens is null and leefvorm is null and betaald_door is null and stuk is null`,
    ` and betaald_door is null and stuk is null and intrekkingsreden is null`,
  ),
  `create table if not exists inkomensafhandeling (
    aanvraag text not null,
    feit integer not null,
    toelichting text not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint inkomensafhandeling_pkey primary key (aanvraag, feit),
    constraint inkomensafhandeling_van_feit foreign key (aanvraag, feit) references inkomensfeit (aanvraag, volgnummer),
    constraint inkomensafhandeling_toelichting_geldig check (btrim(toelichting) <> '' and length(toelichting) <= 2000)
  )`,
  `do $$
   begin
     execute format('grant select, insert on inkomensafhandeling to %I',
       'inkomen_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
] as const;

const STAPPEN_DOWN = [
  `do $$
   begin
     if exists (select 1 from inkomensfeit where soort in ('teruggave', 'toevoeging ingetrokken')) then
       raise exception 'er is na een besluit iets over de eigen bijdrage vastgelegd; dat gaat niet weg (ADR-0047)';
     end if;
     if to_regclass('public.inkomensafhandeling') is not null then
       if exists (select 1 from inkomensafhandeling) then
         raise exception 'er is een feit van na een besluit afgehandeld; de tabel gaat niet weg (ADR-0047)';
       end if;
     end if;
   end
   $$`,
  `drop table if exists inkomensafhandeling`,
  ...waarde('', ''),
  ...['betaald_door', 'stuk', 'intrekkingsreden'].map(
    (kolom) => `alter table inkomensfeit drop column if exists ${kolom}`,
  ),
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

// Terug kan alleen zolang er na een besluit niets is vastgelegd.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
}
