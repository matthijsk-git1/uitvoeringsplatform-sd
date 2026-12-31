import { type Kysely, sql } from 'kysely';

// Een aanvraag jeugdhulp afwijzen (R-093 in docs/context/jeugd/regels.md; ADR-0055, optie 1A). Zoals 0129 bij de Wmo.
//
// - `jeugdbesluitconcept`: de uitkomst (`toekenning` of `afwijzing`) en wat de consulent bij een afwijzing vastlegt: de gronden, wat de gemeente
//   vroeg en op welke dagen, en of de afwijzing steunt op gegevens die afwijken. Een concept mag onvolledig zijn, maar mengt de twee uitkomsten nooit.
// - `gemeente_instelling.jeugd_verordening_artikel`: het artikel uit de verordening over eigen mogelijkheden (B-024 art. 2.9). Leeg: die grond kan
//   niet. De geschiedenis van de inrichting (migratie 0065) neemt de kolom vanzelf mee.
// - `jeugdaanbieding.artikel_verordening`: het artikel waarop de afwijzing toen steunde. Is het intussen anders, dan geldt de aanbieding niet meer.
//
// Wat er al staat, is een toekenning: iets anders kon niet. De app-rol leest en voegt toe op de twee tabellen, en leest de instelling; dat geldt ook
// voor deze kolommen. Het besluit zelf zegt in de momentopname wat de uitkomst is.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const OPDRACHTEN = [
  `alter table jeugdbesluitconcept add column if not exists uitkomst text not null default 'toekenning'`,
  `alter table jeugdbesluitconcept add column if not exists afwijzingsgronden text[]`,
  `alter table jeugdbesluitconcept add column if not exists gevraagd text`,
  `alter table jeugdbesluitconcept add column if not exists gevraagd_op date[]`,
  `alter table jeugdbesluitconcept add column if not exists steunt_op_afwijkende_gegevens boolean`,
  `alter table jeugdbesluitconcept drop constraint if exists jeugdbesluitconcept_past_bij_uitkomst`,
  // Een check laat onbekend door: daarom `case` met alleen `is null`, `is not null` en vergelijkingen op wat al niet null is.
  `alter table jeugdbesluitconcept add constraint jeugdbesluitconcept_past_bij_uitkomst check (case uitkomst
    when 'toekenning' then
      num_nonnulls(afwijzingsgronden, gevraagd, gevraagd_op, steunt_op_afwijkende_gegevens) = 0
    when 'afwijzing' then
      num_nulls(afwijzingsgronden, gevraagd_op) = 0
      and afwijzingsgronden <@ array['eigen mogelijkheden', 'andere wet', 'andere gemeente', 'werkt niet mee']
      and ('werkt niet mee' = any(afwijzingsgronden) or (gevraagd is null and cardinality(gevraagd_op) = 0))
      and num_nonnulls(aanbieder, ingangsdatum, einddatum, omvang_volume, omvang_eenheid, omvang_frequentie,
        reden_niet_via_berichtenverkeer, telefoon_ouder) = 0
    else false end)`,
  `alter table gemeente_instelling add column if not exists jeugd_verordening_artikel text`,
  `alter table gemeente_instelling drop constraint if exists gemeente_instelling_jeugd_verordening_artikel_gevuld`,
  `alter table gemeente_instelling add constraint gemeente_instelling_jeugd_verordening_artikel_gevuld
    check (char_length(btrim(jeugd_verordening_artikel)) between 1 and 300)`,
  `alter table jeugdaanbieding add column if not exists artikel_verordening text`,
  `alter table jeugdaanbieding drop constraint if exists jeugdaanbieding_artikel_bij_afwijzing`,
  `alter table jeugdaanbieding add constraint jeugdaanbieding_artikel_bij_afwijzing
    check (artikel_verordening is null or num_nonnulls(categorie, code) = 0)`,
] as const;

// Terug kan alleen zolang er geen afwijzing is: zonder de kolommen zou ze een leeg concept lijken.
const TERUG = [
  `do $$
   begin
     if exists (select from information_schema.columns
                where table_schema = current_schema() and table_name = 'jeugdbesluitconcept' and column_name = 'uitkomst') then
       if exists (select 1 from jeugdbesluitconcept where uitkomst = 'afwijzing') then
         raise exception 'er is een afwijzing van jeugdhulp; de kolommen gaan niet weg';
       end if;
     end if;
   end
   $$`,
  `alter table jeugdaanbieding drop constraint if exists jeugdaanbieding_artikel_bij_afwijzing`,
  `alter table jeugdaanbieding drop column if exists artikel_verordening`,
  `alter table gemeente_instelling drop constraint if exists gemeente_instelling_jeugd_verordening_artikel_gevuld`,
  `alter table gemeente_instelling drop column if exists jeugd_verordening_artikel`,
  `alter table jeugdbesluitconcept drop constraint if exists jeugdbesluitconcept_past_bij_uitkomst`,
  `alter table jeugdbesluitconcept drop column if exists uitkomst, drop column if exists afwijzingsgronden,
    drop column if exists gevraagd, drop column if exists gevraagd_op,
    drop column if exists steunt_op_afwijkende_gegevens`,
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
