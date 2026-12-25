import { type Kysely, sql } from 'kysely';

// De beheerder ziet per team de laatste wijzigingen: wie, wanneer en wat (R-023 in docs/context/wmo-melding/regels.md; ADR-0035, aanvulling
// 2026-12-25; AUD-075).
//
// `teambeheer_<gemeente>` heeft geen recht op de geschiedenis zelf (migratie 0026 en 0065), en krijgt dat ook niet. Zij leest deze view, met
// alleen wat over een team gaat:
// - `team_geschiedenis`: aangemaakt, of een andere naam, met de naam ervoor.
// - `teamlid_geschiedenis`: wie erbij kwam of wegging, met welke rol.
// - `inrichting_geschiedenis`: alleen of nieuwe zaken bij dit team gingen binnenkomen of daar ophielden (migratie 0075). De rest van de
//   inrichting staat er niet in.
//
// Wijzigingen uit één transactie hebben hetzelfde tijdstip. Daarvoor zijn de laatste twee kolommen: eerst `bron` (een team is er vóór zijn
// leden, en vóór de keuze dat het nieuwe zaken krijgt), dan `nummer` binnen die bron, als getal en niet als tekst.
//
// Een rij `beginstand` staat er niet in: daarvan weet niemand wie en wanneer. Alleen een view en een leesrecht, geen gegevens. Herhaalbaar en
// zonder eigen transactie (LES-0014).

const VIEW = `create or replace view teamwijziging with (security_barrier = true) as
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
    cross join (values ('wmo_team'), ('jeugdteam')) k (kolom)
    cross join (values ('van'), ('naar')) r (richting)
  where g.tabel = 'gemeente_instelling' and g.soort = 'wijzigen' and g.oud ? k.kolom
    and g.oud->>k.kolom is distinct from g.nieuw->>k.kolom
    and case r.richting when 'naar' then g.nieuw->>k.kolom else g.oud->>k.kolom end is not null`;

const RECHT = `do $$
   declare
     teambeheer text := 'teambeheer_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     if not exists (select from pg_roles where rolname = teambeheer) then
       raise exception 'rol % ontbreekt: het init-script van postgres maakt hem bij een leeg volume (pnpm infra:down)',
         teambeheer;
     end if;
     execute format('grant select on teamwijziging to %I', teambeheer);
   end
   $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of [VIEW, RECHT]) await sql.raw(opdracht).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await sql`drop view if exists teamwijziging`.execute(db);
}
