import { type Kysely, sql } from 'kysely';

// Een document bij een aanvraag bijzondere bijstand (R-060 in docs/context/inkomen/regels.md; ADR-0030; ADR-0050, optie 3A). Zoals `jeugddocument`
// (0048): de inhoud staat in de objectopslag, hier staan de sleutel, de versie en het SHA-256. Het object staat in de bucket van Inkomen, waar alleen
// de sleutel van Inkomen bij kan.
//
// - `soort` kent er nu één: het besluit van de Raad voor Rechtsbijstand. Een inwoner kan er meer dan een toevoegen, bijvoorbeeld een beter leesbare.
// - Geen bestandsnaam en geen omschrijving: die kunnen zeggen waar de rechtszaak over gaat.
// - Alleen `inkomen_<gemeente>` leest en voegt toe; niemand wijzigt of verwijdert.
//
// Up weigert als de rol ontbreekt, zoals 0086. Herhaalbaar en zonder eigen transactie (LES-0014).

const STAPPEN_UP = [
  `create table if not exists inkomensdocument (
    id text primary key,
    aanvraag text not null references inkomensaanvraag (id),
    soort text not null,
    mediatype text not null,
    grootte integer not null,
    sha256 text not null,
    objectsleutel text not null,
    objectversie text not null,
    herkomst text not null,
    toegevoegd_door text not null,
    toegevoegd_op timestamptz not null,
    inzending uuid,
    constraint inkomensdocument_soort_geldig check (soort in ('besluit van de Raad')),
    constraint inkomensdocument_mediatype_geldig check (mediatype in ('application/pdf', 'image/jpeg', 'image/png')),
    constraint inkomensdocument_grootte_geldig check (grootte between 1 and 5242880),
    constraint inkomensdocument_sha256_geldig check (sha256 ~ '^[0-9a-f]{64}$'),
    constraint inkomensdocument_object_uniek unique (objectsleutel, objectversie),
    constraint inkomensdocument_herkomst_geldig check (herkomst in ('inwoner', 'medewerker')),
    constraint inkomensdocument_door_gevuld check (btrim(toegevoegd_door) <> '')
  )`,
  `create index if not exists inkomensdocument_aanvraag on inkomensdocument (aanvraag, toegevoegd_op)`,
  `create unique index if not exists inkomensdocument_inzending on inkomensdocument (inzending)`,
  `do $$
   declare inkomen text := 'inkomen_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     if not exists (select from pg_roles where rolname = inkomen) then
       raise exception 'rol % ontbreekt: draai eerst het commando "rollen --voer-uit" van de API (ADR-0050)', inkomen;
     end if;
     execute format('grant select, insert on inkomensdocument to %I', inkomen);
   end
   $$`,
] as const;

const WEIGER_ALS_ER_IETS_IS = `
  do $$
  begin
    if to_regclass('public.inkomensdocument') is not null then
      if exists (select 1 from inkomensdocument) then
        raise exception 'er zijn documenten bij aanvragen bijzondere bijstand; de tabel gaat niet weg (ADR-0030)';
      end if;
    end if;
  end
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of STAPPEN_UP) await sql.raw(opdracht).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  await sql.raw(WEIGER_ALS_ER_IETS_IS).execute(db);
  await db.schema.dropTable('inkomensdocument').ifExists().execute();
}
