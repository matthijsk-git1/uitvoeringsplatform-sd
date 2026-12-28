import { type Kysely, sql } from 'kysely';

// Een team hoort bij één domein (ADR-0042; R-041 in docs/context/jeugd/regels.md). Elk bestaand team is van de Wmo, en een
// team zonder opgave ook: wat nu teams maakt (de beheerroutes, scripts/lokaal.sh, de testdrivers) kent alleen de Wmo.
//
// Het domein verandert nooit, voor geen enkele rol: een team met zaken van het ene domein zou anders ineens onder het
// andere vallen. De geschiedenis van migratie 0026 legt het domein daarom niet apart vast. [P]
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const VAST = `
  create or replace function team_domein_vast() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    if new.domein is distinct from old.domein then
      raise exception 'het domein van een team verandert niet: maak een nieuw team (ADR-0042)';
    end if;
    return new;
  end
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  for (const opdracht of [
    `alter table team add column if not exists domein text not null default 'wmo'`,
    `alter table team drop constraint if exists team_domein_geldig`,
    `alter table team add constraint team_domein_geldig check (domein in ('wmo', 'jeugd'))`,
    VAST,
    `drop trigger if exists team_domein_vast on team`,
    `create trigger team_domein_vast before update on team for each row execute function team_domein_vast()`,
  ]) {
    // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
    await sql.raw(opdracht).execute(db);
  }
}

// Terug kan alleen zolang er geen team van een ander domein is; dat zou anders ongemerkt een Wmo-team worden.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    do $$
    begin
      if exists (select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'team' and column_name = 'domein') then
        if exists (select 1 from team where domein <> 'wmo') then
          raise exception 'er zijn teams van een ander domein dan de Wmo; de kolom gaat niet weg (ADR-0042)';
        end if;
      end if;
    end
    $$`.execute(db);
  await sql`drop trigger if exists team_domein_vast on team`.execute(db);
  await sql`drop function if exists team_domein_vast()`.execute(db);
  await sql`alter table team drop constraint if exists team_domein_geldig`.execute(db);
  await sql`alter table team drop column if exists domein`.execute(db);
}
