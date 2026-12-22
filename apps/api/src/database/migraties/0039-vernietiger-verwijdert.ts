import { type Kysely, sql } from 'kysely';

// Wat de rol vernietiger_<gemeente> nodig heeft om een zaak te vernietigen (R-036; ADR-0041, optie 3A; ADR-0012).
// Migratie 0038 gaf haar de verklaring, de objectsleutels en het toevoegen aan `audit`; hier komt het lezen en het
// verwijderen van de zaak zelf bij. De minste rechten:
// - Verwijderen (DELETE) mag ze uit de tabellen van een zaak en uit de tabellen van een persoon. Niet uit `audit`,
//   niet uit de oordelen en de verklaringen, niet uit teams, medewerkers, contactmomenten of het selectiebesluit.
// - Lezen (SELECT) mag ze alleen de kolommen waarop ze zoekt: sleutels, de status, het team, de dagtekening van de
//   beschikking en de objectsleutel van een document. Geen hulpvraag, geen verslag, geen naam, geen BSN, geen adres.
//   Van `audit` alles behalve de actor: daaruit volgt de laatste wijziging van de zaak (R-034), de derde toets vóór
//   het vernietigen.
// - Wijzigen (UPDATE) mag ze nergens. Een rij vergrendelen met `for update` vraagt in postgres het recht om te
//   wijzigen; daarom vergrendelt ze de melding met de functie `vergrendel_melding_voor_vernietigen`, die van de
//   beheerrol is en met haar rechten draait (SECURITY DEFINER, zoals in migratie 0026). De functie doet alleen dat, en
//   alleen de vernietiger mag haar aanroepen. De lock geldt tot het einde van de transactie (ADR-0033).
// - De stand van de database (`kysely_migration`) mag ze lezen: de verklaring noemt haar als de versie van het
//   systeem.
//
// Een nieuwe tabel die naar een melding verwijst, hoort in VERWIJDEREN: de vreemde sleutels zijn `no action`, dus
// zonder het recht mislukt het vernietigen in plaats van iets achter te laten. Een integratietest loopt de vreemde
// sleutels na (`apps/api/src/archief/vernietigen.integratie.test.ts`).
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

/** De tabellen van een zaak en van een persoon: alleen hier mag de vernietiger verwijderen. */
const VERWIJDEREN = [
  'melding',
  'betrokkenheid',
  'taak',
  'taakafhandeling',
  'verslag',
  'verslagconcept',
  'conceptonderwerp',
  'verslagversie',
  'versieonderwerp',
  'reactie',
  'correctieverzoek',
  'correctieafhandeling',
  'toewijzing',
  'signaal',
  'document',
  'documentvrijgave',
  'contactmomentmelding',
  'bericht',
  'kennisgevingverzending',
  'kennisgeving_opnieuw_instellen',
  'aanvraag',
  'conceptbeschikking',
  'aanbieding',
  'toets',
  'beschikking',
  'toewijzing_aanbieder',
  'uitgaand_bericht',
  'verzendpoging',
  'retourbericht',
  'nagebootste_keten_aanwijzing',
  'persoon',
  'herkomst',
  'instemming_portaal',
  'kennisgevingvoorkeur',
] as const;

/** Per tabel de kolommen die de vernietiger mag lezen: alleen waarop ze zoekt. */
const LEZEN: Readonly<Record<string, readonly string[]>> = {
  melding: ['id', 'status', 'team'],
  betrokkenheid: ['melding', 'persoon', 'koppelherkomst'],
  taak: ['id', 'melding', 'persoon', 'kandidaat'],
  taakafhandeling: ['taak'],
  verslag: ['id', 'melding'],
  verslagconcept: ['verslag'],
  conceptonderwerp: ['verslag'],
  verslagversie: ['verslag', 'verstrekt_aan'],
  versieonderwerp: ['verslag'],
  reactie: ['verslag', 'persoon'],
  correctieverzoek: ['id', 'verslag', 'persoon'],
  correctieafhandeling: ['verslag'],
  toewijzing: ['melding'],
  signaal: ['melding'],
  document: ['id', 'melding', 'objectsleutel'],
  documentvrijgave: ['document'],
  contactmomentmelding: ['melding'],
  contactmoment: ['persoon'],
  bericht: ['id', 'melding', 'persoon'],
  kennisgevingverzending: ['bericht', 'voorkeur'],
  kennisgeving_opnieuw_instellen: ['bericht', 'persoon'],
  aanvraag: ['id', 'melding'],
  conceptbeschikking: ['aanvraag'],
  aanbieding: ['aanvraag'],
  toets: ['aanvraag'],
  beschikking: ['aanvraag', 'dagtekening'],
  toewijzing_aanbieder: ['id', 'melding'],
  uitgaand_bericht: ['id', 'toewijzing'],
  verzendpoging: ['bericht'],
  retourbericht: ['bericht'],
  nagebootste_keten_aanwijzing: ['aanvraag'],
  persoon: ['id', 'bsn_herkomst', 'gegevens_herkomst'],
  herkomst: ['id'],
  instemming_portaal: ['persoon'],
  kennisgevingvoorkeur: ['id', 'persoon'],
  teamlid: ['team', 'rol'],
  audit: ['id', 'tijdstip', 'gemeente', 'actortype', 'handeling', 'objecttype', 'object_id', 'doel'],
  kysely_migration: ['name'],
};

const FUNCTIE = `
  create or replace function vergrendel_melding_voor_vernietigen(_zaak text) returns text
  language sql
  security definer
  set search_path = pg_catalog, public
  as $$
    select m.team from public.melding m where m.id = _zaak for update
  $$`;

const GRANTS = `
  DO $$
  DECLARE
    vernietiger text := 'vernietiger_' || substring(current_database() from '^gemeente_(.+)$');
  BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = vernietiger) THEN
      RAISE EXCEPTION 'rol % ontbreekt: het init-script van postgres maakt hem bij een leeg volume (pnpm infra:down)',
        vernietiger;
    END IF;
    EXECUTE format('GRANT DELETE ON ${VERWIJDEREN.join(', ')} TO %I', vernietiger);
${Object.entries(LEZEN)
  .map(
    ([tabel, kolommen]) =>
      `    EXECUTE format('GRANT SELECT (${kolommen.join(', ')}) ON ${tabel} TO %I', vernietiger);`,
  )
  .join('\n')}
    REVOKE ALL ON FUNCTION vergrendel_melding_voor_vernietigen(text) FROM PUBLIC;
    EXECUTE format('GRANT EXECUTE ON FUNCTION vergrendel_melding_voor_vernietigen(text) TO %I', vernietiger);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  await sql.raw(FUNCTIE).execute(db);
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  await sql.raw(GRANTS).execute(db);
}

// De rechten en de functie weg; mag twee keer. De rechten van migratie 0038 blijven.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  const intrekken = `
    DO $$
    DECLARE
      vernietiger text := 'vernietiger_' || substring(current_database() from '^gemeente_(.+)$');
    BEGIN
      IF EXISTS (SELECT FROM pg_roles WHERE rolname = vernietiger) THEN
        EXECUTE format('REVOKE DELETE ON ${VERWIJDEREN.join(', ')} FROM %I', vernietiger);
${Object.entries(LEZEN)
  .map(
    ([tabel, kolommen]) =>
      `        EXECUTE format('REVOKE SELECT (${kolommen.join(', ')}) ON ${tabel} FROM %I', vernietiger);`,
  )
  .join('\n')}
      END IF;
    END
    $$`;
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  await sql.raw(intrekken).execute(db);
  await sql`drop function if exists vergrendel_melding_voor_vernietigen(text)`.execute(db);
}
