import { type Kysely, sql } from 'kysely';

// Toewijzen vraagt geen reden als de melding nog geen consulent heeft, en alleen de laatste overdracht is een open taak (R-010 in
// docs/context/wmo-melding/regels.md; ADR-0027 en ADR-0029, aanvulling 2026-12-25; AUD-067; akkoord van Matthijs op 2026-12-25).
//
// - `toewijzing`: een rij `herverdelen` mag zonder reden, en dan ook zonder toelichting, maar alleen als de melding op dat moment bij niemand ligt.
//   Een trigger toetst dat, dus de rij komt vóór de wijziging van de melding. Niet aan de vorige rij, zoals migratie 0075 bij Jeugd: na een
//   herstel kan een melding bij niemand liggen terwijl de geschiedenis nog een consulent noemt. Bij `overdragen` is er altijd een vorige
//   consulent, dus daar blijft de reden verplicht.
// - Het beheer telt een open taak mee bij het beëindigen van een lidmaatschap (R-023, migratie 0036). Daarvoor leest het nu ook wanneer een taak
//   ontstond, want een oudere overdracht telt niet meer.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const rechten = (opdracht: 'grant' | 'revoke', voorzetsel: 'to' | 'from') => `do $$
   begin
     execute format('${opdracht} select (aangemaakt) on taak ${voorzetsel} %I',
       'teambeheer_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`;

const OP = [
  `alter table toewijzing drop constraint if exists toewijzing_hand_compleet`,
  `alter table toewijzing add constraint toewijzing_hand_compleet check (
     case soort
       when 'overdragen' then consulent is not null and reden is not null
       when 'herverdelen' then consulent is not null and (reden is not null or toelichting is null)
       else true end)`,
  `create or replace function toewijzing_reden() returns trigger
   language plpgsql
   set search_path = pg_catalog, public
   as $$
   begin
     if new.soort = 'herverdelen' and new.reden is null
         and (select m.toegewezen_aan from public.melding m where m.id = new.melding) is not null then
       raise exception 'toewijzing_reden: herverdelen vraagt een reden (R-010)';
     end if;
     return new;
   end
   $$`,
  `create or replace trigger toewijzing_reden before insert on toewijzing
     for each row execute function toewijzing_reden()`,
  rechten('grant', 'to'),
] as const;

// Terug kan zolang er niemand zonder reden is toegewezen: de oude check zou die rijen weigeren, en een reden verzinnen we niet.
const TERUG = [
  `do $$
   begin
     if exists (select 1 from toewijzing where soort = 'herverdelen' and reden is null) then
       raise exception 'er zijn meldingen toegewezen zonder reden; die geschiedenis verandert niet (ADR-0027)';
     end if;
   end
   $$`,
  rechten('revoke', 'from'),
  `drop trigger if exists toewijzing_reden on toewijzing`,
  `drop function if exists toewijzing_reden()`,
  `alter table toewijzing drop constraint if exists toewijzing_hand_compleet`,
  `alter table toewijzing add constraint toewijzing_hand_compleet
     check (soort in ('verdeelregel', 'ander team') or (consulent is not null and reden is not null))`,
] as const;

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
