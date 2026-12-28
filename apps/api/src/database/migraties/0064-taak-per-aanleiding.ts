import { type Kysely, sql } from 'kysely';

// Een late afkeur geeft weer werk (R-032 in docs/context/wmo-aanvraag/regels.md; ADR-0038, aanvulling 2026-12-24; AUD-023, #485).
// Migratie 0034 liet per uitgaand bericht één taak `retourbericht` toe, ook als die al was afgehandeld. Keurde de aanbieder het bericht
// daarna af, dan kwam er geen taak meer en merkte niemand dat hij geen opdracht heeft.
//
// - Uniek is nu het bericht met de aanleiding: per aanleiding hoogstens één taak, dus een ronde die zich herhaalt, maakt geen tweede.
//   Dat er nooit een taak naast een open taak komt, beslist de verzender (`vraagtNieuweTaak`).
// - De verzender leest daarvoor de aanleiding van een taak, en van `taakafhandeling` alleen bij welke taak ze hoort: niet door wie,
//   wanneer of met welke reden.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const VERZENDER = `'ketenverzender_' || substring(current_database() from '^gemeente_(.+)$')`;

const OPDRACHTEN = [
  `create unique index if not exists taak_een_per_bericht_en_aanleiding
    on taak (uitgaand_bericht, aanleiding) where uitgaand_bericht is not null`,
  `drop index if exists taak_een_per_uitgaand_bericht`,
  `do $$
   begin
     execute format('grant select (aanleiding) on taak to %I', ${VERZENDER});
     execute format('grant select (taak) on taakafhandeling to %I', ${VERZENDER});
   end
   $$`,
] as const;

// Terug kan zolang geen bericht twee taken heeft; een taak verwijderen kan niet, want daar hangt de afhandeling aan.
const TERUG = [
  `do $$
   begin
     if exists (select 1 from taak where uitgaand_bericht is not null group by uitgaand_bericht having count(*) > 1) then
       raise exception 'er is een bericht met twee taken; de sleutel per bericht kan niet terug';
     end if;
   end
   $$`,
  `create unique index if not exists taak_een_per_uitgaand_bericht
    on taak (uitgaand_bericht) where uitgaand_bericht is not null`,
  `drop index if exists taak_een_per_bericht_en_aanleiding`,
  `do $$
   begin
     execute format('revoke select (aanleiding) on taak from %I', ${VERZENDER});
     execute format('revoke select (taak) on taakafhandeling from %I', ${VERZENDER});
   end
   $$`,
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
