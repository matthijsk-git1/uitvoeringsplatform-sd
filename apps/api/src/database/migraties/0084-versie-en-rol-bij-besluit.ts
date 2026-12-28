import { type Kysely, sql } from 'kysely';

// Bij elk nieuw besluit de versie van het programma en de rol waarin de medewerker besloot (R-030 van wmo-aanvraag, R-043 van jeugd;
// ADR-0037 en ADR-0042, aanvulling 2026-12-25; AUD-073; akkoord van Matthijs op 2026-12-25).
//
// - `programmaversie`: de commit waarvan het image is gebouwd, of `onbekend` buiten een image.
// - `rol`: de rol die het besluit toestond. Per tabel is dat er nu één.
// - Een besluit van vóór deze migratie houdt beide velden leeg: invullen zou een aanname zijn. Daarom dwingt de database ze niet af, maar
//   ze zijn er altijd allebei of geen van beide.
// - De app-rol mag de tabellen al lezen en eraan toevoegen; wijzigen mag niemand.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const BESLUITEN = [
  { tabel: 'beschikking', rol: 'besluitvormer' },
  { tabel: 'jeugdbesluit', rol: 'jeugdbesluitvormer' },
] as const;

const OP = BESLUITEN.flatMap(({ tabel, rol }) => [
  `alter table ${tabel} add column if not exists programmaversie text`,
  `alter table ${tabel} add column if not exists rol text`,
  `alter table ${tabel} drop constraint if exists ${tabel}_versie_en_rol`,
  `alter table ${tabel} add constraint ${tabel}_versie_en_rol check (
     (programmaversie is null and rol is null)
     or (programmaversie is not null and rol is not null and programmaversie ~ '^[0-9A-Za-z._+-]{1,100}$' and rol = '${rol}'))`,
]);

// Terug kan alleen zolang geen besluit de velden draagt: wat er bij een besluit is vastgelegd, gaat niet ongemerkt weg.
const TERUG = [
  `do $$
   declare
     _gevuld boolean;
     _tabel text;
   begin
     foreach _tabel in array array[${BESLUITEN.map(({ tabel }) => `'${tabel}'`).join(', ')}] loop
       if exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = _tabel and column_name = 'programmaversie') then
         execute format('select exists (select 1 from public.%I where programmaversie is not null)', _tabel) into _gevuld;
         if _gevuld then
           raise exception 'er is een besluit met een programmaversie; die gaat niet ongemerkt weg (ADR-0037)';
         end if;
       end if;
     end loop;
   end
   $$`,
  ...BESLUITEN.flatMap(({ tabel }) => [
    `alter table ${tabel} drop constraint if exists ${tabel}_versie_en_rol`,
    `alter table ${tabel} drop column if exists rol`,
    `alter table ${tabel} drop column if exists programmaversie`,
  ]),
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of OP) await sql.raw(opdracht).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of TERUG) await sql.raw(opdracht).execute(db);
}
