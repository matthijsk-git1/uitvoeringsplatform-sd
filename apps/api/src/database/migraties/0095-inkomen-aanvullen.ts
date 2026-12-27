import { type Kysely, sql } from 'kysely';

// Om aanvulling vragen bij Inkomen (R-061 en R-063 in docs/context/inkomen/regels.md; B-007 art. 4:5 en 4:15; ADR-0047, ADR-0050).
//
// - `inkomensaanvulling`: waar de consulent om vroeg, op welke dag en tot en met wanneer. Hoogstens één per aanvraag. De beslistermijn staat er stil door;
//   dat rekent de code uit, het staat nergens.
// - `inkomensontvangst`: een gevraagd stuk dat niet via het portaal kwam, met de dag waarop de gemeente het ontving. Van elke soort telt de vroegste dag.
// - `inkomensdocument.soort`: ook een bewijs van inkomen en de nota van de advocaat. `inkomensbericht.soort`: ook de brief waarin de gemeente vraagt.
// - Alleen `inkomen_<gemeente>` leest en voegt toe; niemand wijzigt of verwijdert.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const STUKKEN = `'besluit van de Raad', 'bewijs van inkomen', 'nota van de advocaat'`;

const soorten = (tabel: string, lijst: string) => [
  `alter table ${tabel} drop constraint if exists ${tabel}_soort_geldig`,
  `alter table ${tabel} add constraint ${tabel}_soort_geldig check (soort in (${lijst}))`,
];

const STAPPEN_UP = [
  ...soorten('inkomensdocument', STUKKEN),
  ...soorten('inkomensbericht', `'ontvangstbevestiging', 'aanvulling gevraagd'`),
  `create table if not exists inkomensaanvulling (
    aanvraag text not null references inkomensaanvraag (id),
    stukken text[] not null,
    gevraagd_op date not null,
    uiterlijk date not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint inkomensaanvulling_pkey primary key (aanvraag),
    constraint inkomensaanvulling_stukken_geldig check (cardinality(stukken) >= 1 and stukken <@ array[${STUKKEN}]),
    constraint inkomensaanvulling_uiterlijk_geldig check (uiterlijk > gevraagd_op)
  )`,
  `create table if not exists inkomensontvangst (
    aanvraag text not null references inkomensaanvulling (aanvraag),
    soort text not null,
    ontvangen_op date not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint inkomensontvangst_pkey primary key (aanvraag, soort, ontvangen_op),
    constraint inkomensontvangst_soort_geldig check (soort in (${STUKKEN}))
  )`,
  `do $$
   begin
     execute format('grant select, insert on inkomensaanvulling, inkomensontvangst to %I',
       'inkomen_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
] as const;

// Een vraag om aanvulling en een document zijn deel van de zaak: terug kan alleen zolang ze er niet zijn.
const STAPPEN_DOWN = [
  `do $$
   begin
     if exists (select 1 from inkomensdocument where soort <> 'besluit van de Raad')
       or exists (select 1 from inkomensbericht where soort <> 'ontvangstbevestiging') then
       raise exception 'er is om aanvulling gevraagd bij bijzondere bijstand; dat gaat niet weg (ADR-0030, ADR-0031)';
     end if;
     if to_regclass('public.inkomensaanvulling') is not null then
       if exists (select 1 from inkomensaanvulling) then
         raise exception 'er is om aanvulling gevraagd bij bijzondere bijstand; de tabellen gaan niet weg (ADR-0047)';
       end if;
     end if;
   end
   $$`,
  `drop table if exists inkomensontvangst, inkomensaanvulling`,
  ...soorten('inkomensdocument', `'besluit van de Raad'`),
  ...soorten('inkomensbericht', `'ontvangstbevestiging'`),
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
}
