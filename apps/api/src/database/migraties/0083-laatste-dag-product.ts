import { type Kysely, sql } from 'kysely';

// Een product of een aanbieder stopt op een dag (R-028 en R-043; ADR-0051, aanvulling 2026-12-25; AUD-071). Tot nu toe kon de gemeente een
// product alleen weghalen, en dan liep een aangeboden besluit van Jeugd vast op een fout.
//
// - `laatste_dag` op `voorziening_product`, `jeugdproduct` en `aanbieder`: de laatste dag waarop hulp nog kan ingaan. Leeg is: geen einde. De
//   vroegste van het product en zijn aanbieder telt. De geschiedenis van de inrichting (migratie 0065) neemt de hele rij, en dus ook deze kolom.
// - Een product dat een besluit of een toewijzing gebruikt, gaat niet weg: een trigger weigert het, ook voor de beheerrol. Bij Jeugd telt ook een
//   concept mee, want dat noemt de aanbieder; bij de Wmo hoort het product bij de voorziening en telt een aangeboden besluit.
// - Een aanbieder met een product, een concept of een toewijzing hield de database al tegen, met een verwijzende sleutel.
// - De rollen die de tabellen lezen, lezen de kolom mee. Alleen de beheerrol schrijft.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const TABELLEN = ['voorziening_product', 'jeugdproduct', 'aanbieder'] as const;

const BLIJFT = `
  create or replace function product_blijft_bij_gebruik() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  declare
    _gebruikt boolean;
  begin
    if tg_table_name = 'jeugdproduct' then
      select exists (select 1 from jeugdbesluitconcept c join jeugdaanvraag a on a.id = c.aanvraag
                     where a.voorziening = old.voorziening and c.aanbieder = old.aanbieder)
          or exists (select 1 from jeugdaanbiedertoewijzing t join jeugdaanvraag a on a.id = t.aanvraag
                     where a.voorziening = old.voorziening and t.aanbieder = old.aanbieder)
        into _gebruikt;
    else
      select exists (select 1 from aanbieding b join aanvraag a on a.id = b.aanvraag where a.voorziening = old.voorziening)
          or exists (select 1 from toewijzing_aanbieder t join aanvraag a on a.id = t.aanvraag where a.voorziening = old.voorziening)
        into _gebruikt;
    end if;
    if _gebruikt then
      raise exception 'een besluit of toewijzing gebruikt het product %: geef het een laatste dag (ADR-0051)', old.code;
    end if;
    return case tg_op when 'DELETE' then old else new end;
  end
  $$`;

const OPDRACHTEN = [
  ...TABELLEN.map((t) => `alter table ${t} add column if not exists laatste_dag date`),
  BLIJFT,
  `drop trigger if exists voorziening_product_blijft on voorziening_product`,
  `create trigger voorziening_product_blijft before delete or update of voorziening on voorziening_product
     for each row execute function product_blijft_bij_gebruik()`,
  `drop trigger if exists jeugdproduct_blijft on jeugdproduct`,
  `create trigger jeugdproduct_blijft before delete or update of voorziening, aanbieder on jeugdproduct
     for each row execute function product_blijft_bij_gebruik()`,
] as const;

// Terug kan alleen zolang er geen laatste dag is: anders is een gestopt product ongemerkt weer te kiezen.
const TERUG = [
  `do $$
   declare
     _gestopt boolean;
     _tabel text;
   begin
     foreach _tabel in array array[${TABELLEN.map((t) => `'${t}'`).join(', ')}] loop
       if exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = _tabel and column_name = 'laatste_dag') then
         execute format('select exists (select 1 from public.%I where laatste_dag is not null)', _tabel) into _gestopt;
         if _gestopt then
           raise exception 'er is een product of aanbieder met een laatste dag; die gaat niet ongemerkt weg';
         end if;
       end if;
     end loop;
   end
   $$`,
  `drop trigger if exists voorziening_product_blijft on voorziening_product`,
  `drop trigger if exists jeugdproduct_blijft on jeugdproduct`,
  `drop function if exists product_blijft_bij_gebruik()`,
  ...TABELLEN.map((t) => `alter table ${t} drop column if exists laatste_dag`),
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
