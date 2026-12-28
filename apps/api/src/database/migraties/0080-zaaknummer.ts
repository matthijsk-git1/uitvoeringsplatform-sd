import { type Kysely, sql } from 'kysely';

// Elke zaak krijgt een kort zaaknummer, zoals 2026-000123 (R-051 in docs/context/wmo-melding/regels.md; ADR-0024, aanvulling 2026-12-25;
// AUD-019; akkoord van Matthijs op 2026-12-25).
//
// - Eén reeks per gemeente voor de Wmo en Jeugd samen: het nummer verraadt het domein niet. De reeks begint niet elk jaar opnieuw; het jaar is
//   dat van registreren, in Nederlandse tijd.
// - De database geeft het nummer, als standaardwaarde. Wijzigen kan de app-rol niet: op `melding` mag zij alleen genoemde kolommen bijwerken, en
//   `jeugdaanvraag` ook.
// - Het nummer is te raden. Het geeft daarom nooit toegang: routes, paden en de audit houden het interne ID.
// - Zaken van vóór deze migratie krijgen een nummer op volgorde van ontvangst, met het jaar van ontvangst.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const TABELLEN = ['melding', 'jeugdaanvraag'] as const;

/** Zes cijfers met nullen ervoor; na 999.999 wordt het nummer langer en niet afgekapt. */
const opgemaakt = (jaar: string, volgnummer: string) =>
  `${jaar} || '-' || lpad(${volgnummer}, greatest(6, length(${volgnummer})), '0')`;

const rechten = (opdracht: 'grant' | 'revoke', voorzetsel: 'to' | 'from') => `do $$
   begin
     execute format('${opdracht} usage on sequence zaaknummer_reeks ${voorzetsel} %I',
       'app_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`;

const OP = [
  `create sequence if not exists zaaknummer_reeks as bigint`,
  `create or replace function volgend_zaaknummer() returns text
   language sql
   volatile
   set search_path = pg_catalog, public
   as $$
     with volgende as (select nextval('public.zaaknummer_reeks')::text as n)
     select ${opgemaakt(`to_char(now() at time zone 'Europe/Amsterdam', 'YYYY')`, 'n')} from volgende
   $$`,
  rechten('grant', 'to'),
  ...TABELLEN.map((t) => `alter table ${t} add column if not exists zaaknummer text`),
  `with oud as (
     select 'melding' as tabel, id, meldingsdatum as dag, coalesce(ontvangen_op, meldingsdatum::timestamptz) as moment
       from melding where zaaknummer is null
     union all
     select 'jeugdaanvraag', id, datum_van_ontvangst, ontvangen_op from jeugdaanvraag where zaaknummer is null
   ), genummerd as materialized (
     select tabel, id, dag, nextval('zaaknummer_reeks')::text as n from (select * from oud order by moment, id) as o
   ), wmo as (
     update melding z set zaaknummer = ${opgemaakt(`to_char(g.dag, 'YYYY')`, 'g.n')}
       from genummerd g where g.tabel = 'melding' and g.id = z.id
   )
   update jeugdaanvraag z set zaaknummer = ${opgemaakt(`to_char(g.dag, 'YYYY')`, 'g.n')}
     from genummerd g where g.tabel = 'jeugdaanvraag' and g.id = z.id`,
  ...TABELLEN.flatMap((t) => [
    `alter table ${t} alter column zaaknummer set default volgend_zaaknummer()`,
    `alter table ${t} alter column zaaknummer set not null`,
    `alter table ${t} drop constraint if exists ${t}_zaaknummer_uniek`,
    `alter table ${t} add constraint ${t}_zaaknummer_uniek unique (zaaknummer)`,
    `alter table ${t} drop constraint if exists ${t}_zaaknummer_geldig`,
    `alter table ${t} add constraint ${t}_zaaknummer_geldig check (zaaknummer ~ '^[0-9]{4}-[0-9]{6,}$')`,
  ]),
] as const;

const TERUG = [
  ...TABELLEN.map((t) => `alter table ${t} drop column if exists zaaknummer`),
  `drop function if exists volgend_zaaknummer()`,
  `drop sequence if exists zaaknummer_reeks`,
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
