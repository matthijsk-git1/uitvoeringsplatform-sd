import { type Kysely, sql } from 'kysely';

// Teams van Inkomen (R-072 in docs/context/inkomen/regels.md; ADR-0042, aanvulling 2026-12-26; AUD-104; akkoord van Matthijs op 2026-12-26).
//
// - Een team kan van het domein `inkomen` zijn, met de rollen `inkomensconsulent` en `inkomensteamleider`. De trigger van migratie 0079 kent ze
//   nu ook, en houdt ze uit een team van de Wmo of Jeugd. De inkomensbesluitvormer en de uitkeringsadministrateur zitten in geen enkel team.
// - `gemeente_instelling.inkomensteam`: het team waar een aanvraag bijzondere bijstand terechtkomt. Leeg betekent dat de gemeente het domein niet
//   gebruikt. Alleen een team van Inkomen kan het zijn. Het beheer kiest het, zoals bij de andere domeinen (migratie 0075).
// - De view `teamwijziging` (migratie 0077) toont ook deze keuze.
//
// Voor de Wmo en Jeugd verandert er niets. Herhaalbaar en zonder eigen transactie (LES-0014).

const teamlidRolPast = (metInkomen: boolean) => `create or replace function teamlid_rol_past() returns trigger
   language plpgsql
   set search_path = pg_catalog, public
   as $$
   declare
     _domein text := (select t.domein from team t where t.id = new.team);
     _van_de_rol text := case new.rol
       when 'consulent' then 'wmo'
       when 'teamleider' then 'wmo'
       when 'jeugdconsulent' then 'jeugd'
       when 'jeugdteamleider' then 'jeugd'${
         metInkomen
           ? `
       when 'inkomensconsulent' then 'inkomen'
       when 'inkomensteamleider' then 'inkomen'`
           : ''
       }
     end;
   begin
     if _van_de_rol is null then
       raise exception 'de rol % hoort bij geen domein (ADR-0042)', new.rol;
     end if;
     if _domein is not null and _domein <> _van_de_rol then
       raise exception 'de rol % past niet bij een team van het domein % (ADR-0042)', new.rol, _domein;
     end if;
     return new;
   end
   $$`;

const grenzen = (domeinen: string, rollen: string) => [
  `alter table team drop constraint if exists team_domein_geldig`,
  `alter table team add constraint team_domein_geldig check (domein in (${domeinen}))`,
  `alter table teamlid drop constraint if exists teamlid_rol_geldig`,
  `alter table teamlid add constraint teamlid_rol_geldig check (rol in (${rollen}))`,
];

/** De view van migratie 0077, met de kolommen van de instelling die een ontvangend team noemen. */
const teamwijziging = (kolommen: string) => `create or replace view teamwijziging with (security_barrier = true) as
  select 't' || g.id as id, g.team, g.tijdstip, g.actor, g.actortype,
    case g.soort when 'toevoegen' then 'team aangemaakt' else 'naam gewijzigd' end as soort,
    g.naam, g.naam_oud, null::text as medewerker, null::text as rol, 1 as bron, g.id as nummer
  from (select *, lag(naam) over (partition by team order by id) as naam_oud from team_geschiedenis) g
  where g.soort in ('toevoegen', 'wijzigen')
  union all
  select 'l' || g.id, g.team, g.tijdstip, g.actor, g.actortype,
    case g.soort when 'toevoegen' then 'lid toegevoegd' else 'lidmaatschap beeindigd' end,
    null, null, g.medewerker, g.rol, 2, g.id
  from teamlid_geschiedenis g
  where g.soort in ('toevoegen', 'verwijderen')
  union all
  select 'i' || g.id || k.kolom || r.richting, case r.richting when 'naar' then g.nieuw->>k.kolom else g.oud->>k.kolom end,
    g.tijdstip, g.actor, g.actortype,
    case r.richting when 'naar' then 'nieuwe zaken hier' else 'nieuwe zaken elders' end, null, null, null, null, 3, g.id
  from inrichting_geschiedenis g
    cross join (values ${kolommen}) k (kolom)
    cross join (values ('van'), ('naar')) r (richting)
  where g.tabel = 'gemeente_instelling' and g.soort = 'wijzigen' and g.oud ? k.kolom
    and g.oud->>k.kolom is distinct from g.nieuw->>k.kolom
    and case r.richting when 'naar' then g.nieuw->>k.kolom else g.oud->>k.kolom end is not null`;

const OP = [
  ...grenzen(
    `'wmo', 'jeugd', 'inkomen'`,
    `'consulent', 'teamleider', 'jeugdconsulent', 'jeugdteamleider', 'inkomensconsulent', 'inkomensteamleider'`,
  ),
  teamlidRolPast(true),
  `create or replace function alleen_een_inkomensteam() returns trigger
   language plpgsql
   set search_path = pg_catalog, public
   as $$
   declare
     _team text := to_jsonb(new)->>tg_argv[0];
   begin
     if exists (select 1 from team t where t.id = _team and t.domein <> 'inkomen') then
       raise exception '%.% wijst alleen naar een team van Inkomen (ADR-0042)', tg_table_name, tg_argv[0];
     end if;
     return new;
   end
   $$`,
  `alter table gemeente_instelling add column if not exists inkomensteam text references team (id)`,
  `create or replace trigger gemeente_instelling_inkomensteam before insert or update of inkomensteam on gemeente_instelling
     for each row execute function alleen_een_inkomensteam('inkomensteam')`,
  teamwijziging(`('wmo_team'), ('jeugdteam'), ('inkomensteam')`),
  `do $$
   begin
     execute format('grant select (inkomensteam), update (inkomensteam) on gemeente_instelling to %I',
       'teambeheer_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
];

const AF = [
  teamwijziging(`('wmo_team'), ('jeugdteam')`),
  `drop trigger if exists gemeente_instelling_inkomensteam on gemeente_instelling`,
  `alter table gemeente_instelling drop column if exists inkomensteam`,
  `drop function if exists alleen_een_inkomensteam()`,
  teamlidRolPast(false),
  ...grenzen(`'wmo', 'jeugd'`, `'consulent', 'teamleider', 'jeugdconsulent', 'jeugdteamleider'`),
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of OP) await sql.raw(opdracht).execute(db);
}

// Terug kan alleen zolang er geen team van Inkomen is: de grens op `team.domein` weigert het anders.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of AF) await sql.raw(opdracht).execute(db);
}
