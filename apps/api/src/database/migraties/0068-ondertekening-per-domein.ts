import { type Kysely, sql } from 'kysely';

// Jeugd ondertekent met een eigen functie en een eigen mandaatbesluit (R-043 in docs/context/jeugd/regels.md; ADR-0042, aanvulling
// 2026-12-24; AUD-030; akkoord van Matthijs op 2026-12-24). Tot nu toe stond onder een besluit over jeugdhulp de functie van de Wmo.
//
// `functie` en `mandaatbesluit` blijven die van de Wmo. `jeugd_functie` en `jeugd_mandaatbesluit` zijn leeg tot de gemeente ze instelt; tot
// dan kan Jeugd geen besluit aanbieden of vaststellen. Er wordt niets overgenomen van de Wmo: of dat mandaat ook voor Jeugd geldt, weet
// alleen de gemeente.
//
// De twee testgemeenten krijgen een synthetische functie en een synthetisch mandaatbesluit, alleen als de kolommen er net bij komen: nog een
// keer up vult niet in wat de gemeente leeg maakte. De trigger van migratie 0065 legt dat vast in de geschiedenis van de inrichting. De
// app-rol heeft select op de hele tabel, en dus ook op deze kolommen.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const OP = `do $$
  declare
    gemeente text := substring(current_database() from '^gemeente_(.+)$');
  begin
    if exists (select 1 from information_schema.columns
        where table_schema = 'public' and table_name = 'gemeente_instelling' and column_name = 'jeugd_functie') then
      return;
    end if;
    alter table gemeente_instelling
      add column jeugd_functie text,
      add column jeugd_mandaatbesluit text,
      add constraint gemeente_instelling_jeugd_functie_gevuld
        check (jeugd_functie is null or char_length(btrim(jeugd_functie)) > 0),
      add constraint gemeente_instelling_jeugd_mandaatbesluit_gevuld
        check (jeugd_mandaatbesluit is null or char_length(btrim(jeugd_mandaatbesluit)) > 0);
    if gemeente in ('vlietdorp', 'heuvelstad') then
      update gemeente_instelling set jeugd_functie = 'teammanager Jeugd',
        jeugd_mandaatbesluit = 'Mandaatbesluit Jeugd ' || initcap(gemeente) || ' 2026 (synthetisch)';
    end if;
  end
  $$`;

const TERUG = `alter table gemeente_instelling
  drop column if exists jeugd_functie, drop column if exists jeugd_mandaatbesluit`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  await sql.raw(OP).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  await sql.raw(TERUG).execute(db);
}
