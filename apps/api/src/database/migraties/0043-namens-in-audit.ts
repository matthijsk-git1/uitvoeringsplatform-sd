import { type Kysely, sql } from 'kysely';

// `namens` in de audit (ADR-0043, optie 3A; R-039 in docs/context/jeugd/regels.md): het interne ID van het kind voor wie
// een ouder handelde. Leeg bij de Wmo en bij elke regel van vóór deze migratie: leeg zegt dus "niet namens iemand, of niet
// vastgelegd", en nooit iets anders. Nooit een BSN of een naam.
//
// - De rechten op `audit` gelden voor de hele tabel (migratie 0001, 0017, 0027, 0032 en 0038), dus ook voor deze kolom. De
//   rol vernietiger_<gemeente> leest `audit` per kolom (migratie 0039) en krijgt `namens` niet: ze heeft hem niet nodig.
// - Geen verwijzende sleutel naar `persoon`, zoals bij `actor` en `object_id`: de audit blijft als de persoon weg is.
//
// Herstel (LES-0014): de migratie draait ook op een database die net uit een oudere back-up komt; de bewaarde auditregels van
// na de back-up gaan daarna terug mét hun `namens` (scripts/ci/test-herstel-schema.sh). Herhaalbaar en zonder eigen
// transactie.

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await sql`alter table audit add column if not exists namens text`.execute(db);
}

// Terug kan alleen zolang niemand namens iemand handelde: de audit groeit alleen (ADR-0012).
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    do $$
    begin
      if exists (select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'audit' and column_name = 'namens') then
        if exists (select 1 from audit where namens is not null) then
          raise exception 'de audit bevat regels met namens; die kolom gaat niet meer weg (ADR-0043)';
        end if;
        alter table audit drop column namens;
      end if;
    end
    $$`.execute(db);
}
