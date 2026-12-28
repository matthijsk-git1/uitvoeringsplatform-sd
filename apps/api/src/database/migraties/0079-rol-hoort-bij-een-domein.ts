import { type Kysely, sql } from 'kysely';

// Een rol in een team hoort uitdrukkelijk bij een domein (ADR-0042, aanvulling 2026-12-25; AUD-054).
//
// De trigger van migratie 0046 telde elke rol die niet met `jeugd` begint als een rol van de Wmo. Voor de vier rollen van nu klopt dat. Een rol
// van een derde domein zou in een Wmo-team kunnen, en niet in een team van het eigen domein. Nu staat elke rol met haar domein in
// de trigger, dezelfde als in `TEAMROLLEN_PER_DOMEIN` van de code. Wat er niet staat, kan in geen enkel team.
//
// Alleen de functie van de trigger: geen gegevens, en voor de Wmo en Jeugd verandert er niets. Herhaalbaar en zonder eigen transactie
// (LES-0014).

const functie = (
  domeinVanDeRol: string,
  onbekend: string,
) => `create or replace function teamlid_rol_past() returns trigger
   language plpgsql
   set search_path = pg_catalog, public
   as $$
   declare
     _domein text := (select t.domein from team t where t.id = new.team);
     _van_de_rol text := ${domeinVanDeRol};
   begin
     ${onbekend}
     if _domein is not null and _domein <> _van_de_rol then
       raise exception 'de rol % past niet bij een team van het domein % (ADR-0042)', new.rol, _domein;
     end if;
     return new;
   end
   $$`;

const UITDRUKKELIJK = functie(
  `case new.rol
       when 'consulent' then 'wmo'
       when 'teamleider' then 'wmo'
       when 'jeugdconsulent' then 'jeugd'
       when 'jeugdteamleider' then 'jeugd'
     end`,
  `if _van_de_rol is null then
       raise exception 'de rol % hoort bij geen domein (ADR-0042)', new.rol;
     end if;`,
);

/** Zoals in migratie 0046. */
const ZOALS_HET_WAS = functie(`case when new.rol like 'jeugd%' then 'jeugd' else 'wmo' end`, '');

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  await sql.raw(UITDRUKKELIJK).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  await sql.raw(ZOALS_HET_WAS).execute(db);
}
