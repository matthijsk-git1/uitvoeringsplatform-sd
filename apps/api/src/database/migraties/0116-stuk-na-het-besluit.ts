import { type Kysely, sql } from 'kysely';
import { geslotenDossier } from './0109-inkomensdossier-sluiten.js';
import { OOK_BUITEN_HET_SYSTEEM } from './0112-betaling-buiten-het-systeem.js';

// Een stuk na het besluit bij bijzondere bijstand (R-070 en R-071 in docs/context/inkomen/regels.md; ADR-0047, aanvulling 2026-12-28; V-I34).
//
// - `inkomensdocument.soort`: ook een bewijs van teruggave.
// - `inkomensstukafhandeling`: de consulent beoordeelde een stuk dat na het besluit kwam. Precies een van de twee: het feit dat het gaf, of waarom het niets gaf. Hoogstens
//   één keer per stuk. De taak zelf staat nergens (ADR-0029): ze volgt uit het stuk, het besluit en deze tabel.
// - `gesloten_inkomensdossier` (0112): een stuk van na het sluiten opent het dossier weer. Het sluit opnieuw met een eigen rij.
// - `inkomen_<gemeente>` leest en voegt toe. `vernietiger_<gemeente>` verwijdert, en leest alleen het nummer.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const STUKKEN = `'besluit van de Raad', 'bewijs van inkomen', 'nota van de advocaat'`;
const soorten = (lijst: string) => [
  `alter table inkomensdocument drop constraint if exists inkomensdocument_soort_geldig`,
  `alter table inkomensdocument add constraint inkomensdocument_soort_geldig check (soort in (${lijst}))`,
];

const metRollen = (opdrachten: readonly string[]) => `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     ${opdrachten.join('\n     ')}
   end
   $$`;

const STAPPEN_UP = [
  ...soorten(`${STUKKEN}, 'bewijs van teruggave'`),
  // Voor de sleutel hieronder: een stuk wordt alleen beoordeeld bij de eigen aanvraag.
  `create unique index if not exists inkomensdocument_bij_aanvraag on inkomensdocument (aanvraag, id)`,
  `create table if not exists inkomensstukafhandeling (
    aanvraag text not null,
    document text not null,
    toelichting text,
    feit integer,
    actor text not null,
    tijdstip timestamptz not null,
    constraint inkomensstukafhandeling_pkey primary key (aanvraag, document),
    constraint inkomensstukafhandeling_van_document foreign key (aanvraag, document) references inkomensdocument (aanvraag, id),
    constraint inkomensstukafhandeling_van_feit foreign key (aanvraag, feit) references inkomensfeit (aanvraag, volgnummer),
    constraint inkomensstukafhandeling_een_van_beide check ((toelichting is null) <> (feit is null)),
    constraint inkomensstukafhandeling_toelichting_geldig check (btrim(toelichting) <> '' and char_length(toelichting) <= 2000)
  )`,
  geslotenDossier(
    OOK_BUITEN_HET_SYSTEEM,
    `
      and not exists (select 1 from inkomensdocument d where d.aanvraag = s.aanvraag and d.toegevoegd_op > s.tijdstip)`,
  ),
  metRollen([
    `execute format('grant select, insert on inkomensstukafhandeling to %I', 'inkomen_' || gemeente);`,
    `execute format('grant delete, select (aanvraag) on inkomensstukafhandeling to %I', 'vernietiger_' || gemeente);`,
  ]),
] as const;

const STAPPEN_DOWN = [
  `do $$
   begin
     if exists (select 1 from inkomensdocument where soort = 'bewijs van teruggave') then
       raise exception 'er zijn bewijzen van teruggave bij bijzondere bijstand; die gaan niet weg (ADR-0030)';
     end if;
     if to_regclass('public.inkomensstukafhandeling') is not null then
       if exists (select 1 from inkomensstukafhandeling) then
         raise exception 'er zijn stukken van na het besluit beoordeeld; de tabel gaat niet weg (R-070)';
       end if;
     end if;
   end
   $$`,
  geslotenDossier(OOK_BUITEN_HET_SYSTEEM),
  `drop table if exists inkomensstukafhandeling`,
  `drop index if exists inkomensdocument_bij_aanvraag`,
  ...soorten(STUKKEN),
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

// Een stuk en wat de consulent ermee deed, zijn deel van de zaak: terug kan alleen zolang ze er niet zijn.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
}
