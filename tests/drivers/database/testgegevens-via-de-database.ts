import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { type ColumnType, type Generated, Kysely, PostgresDialect, type RawBuilder, sql } from 'kysely';
import pg from 'pg';
import type {
  InkomensaanvraagTabel,
  InkomensaanvullingTabel,
  InkomensdocumentTabel,
  InkomensfeitTabel,
} from '../../../apps/api/src/database/schema.ts';
import {
  type GeldendeRegel,
  geldendeRegel,
  legRegelVast,
  zetRegelTerug,
} from '../../../apps/api/src/testhulp/verdeelregel.testhulp.ts';
import { koppelWijk, zetAdresInWijk } from '../../../apps/api/src/testhulp/wijk.testhulp.ts';
import {
  type Auditregel,
  type AuditregelOverDeToewijzing,
  type AuditregelOverDeZaak,
  type AuditregelOverMelding,
  type BerichtVoorDeAanbieder,
  type CliëntVanDeZaak,
  type Ketengedrag,
  type ToewijzingInDeWachtrij,
  type Verzendmoment,
  BeheerTestgegevens,
  type Geschiedenisregel,
  type NieuweAuditregel,
  type Teamrol,
  type Verdeling,
  type Verklaring,
  type Vernietigingsrun,
  type ZaakUitHetVerleden,
} from '../../dsl/poorten.ts';
import { gebruikerId, herstelRollen, voegRolToe } from '../api/aanmelden.ts';
import { brpGegevensBij, bsnVan, ONBEKEND_BSN } from '../bsn.ts';
import {
  eigenAdres,
  apiId,
  bekendeGebruikers,
  gebruikersnaam,
  gemeentecode,
  gemeenteVan,
  geplandeOndertekeningen,
  geplandeProducten,
  gedaneVoorstellen,
  gewijzigdeControles,
  gewijzigdeSignaalgrenzen,
  nieuweAanbieders,
  gemeenteVanTeam,
  idUitSpecificatie,
  idVanTeam,
  isVanDitScenario,
  legTeamVast,
  SCENARIOWIJK,
  STANDAARDTEAM,
  teamnaam,
  teamsVanHetScenario,
  teamUitNaam,
  legVast,
  omgeving,
  uniekId,
} from '../context.ts';

// Database-driver (ADR-0016): synthetische meldingen erin en de audittrail uitlezen, als
// app-rol van de gemeente, net als de API (ADR-0012). Teams en lidmaatschappen mag de app-rol
// alleen lezen (ADR-0020); die zet de driver klaar als beheerrol.

interface Gebruiksteller {
  /** JJJJ-MM-DD, altijd een maandag. */
  week: string;
  soort: string;
  onderwerp: string;
  bij: string;
  aantal: number;
}

interface Schema {
  melding: {
    id: string;
    /** Uit de reeks van de gemeente (migratie 0080, R-051). */
    zaaknummer: ColumnType<string, never, never>;
    meldingsdatum: string;
    toegewezen_aan: string | null;
    team: string;
    status: ColumnType<string, string | undefined, string>;
    hulpvraag: ColumnType<string | null, string | null | undefined, string | null>;
  };
  audit: {
    /** bigserial; pg levert bigint als string. */
    id: string;
    actor: string;
    actortype: string;
    handeling: string;
    objecttype: string;
    object_id: string;
    doel: string;
    tijdstip: Date;
  };
  contactmoment: { id: string; persoon: string | null; vastgelegd_door: string };
  contactmomentmelding: { contactmoment: string; melding: string };
  verdeelregel: { id: string; versie: number; team: string; soort: string };
  /** Zonder domein is een team van de Wmo (migratie 0044, ADR-0042). */
  team: { id: string; naam: string; domein?: string };
  gemeente_instelling: {
    jeugdteam: string | null;
    jeugd_verordening_artikel: string | null;
    inkomensteam: string | null;
    gebruik_tellen: boolean;
  };
  /** Aantallen per week, zonder persoon of zaak (R-087, migratie 0128). */
  gebruiksteller: Gebruiksteller;
  /** Wie een besluit ondertekent, per domein en ingangsdag (R-074, migratie 0117). Groeit alleen. */
  ondertekening: {
    id: Generated<number>;
    domein: string;
    geldt_van: Generated<string>;
    functie: string | null;
    mandaatbesluit: string | null;
    ingetrokken: Generated<boolean>;
  };
  /** De bedragen van Inkomen (ADR-0048, migratie 0088). */
  parameter: {
    id: Generated<number>;
    naam: string;
    niveau: string;
    eenheid: string;
    waarde: number;
    geldt_van: string;
    geldt_tot_en_met: string;
    bron: string;
  };
  inkomensaanvraag: InkomensaanvraagTabel;
  inkomensfeit: InkomensfeitTabel;
  inkomensaanvulling: InkomensaanvullingTabel;
  /** Alleen gelezen (ADR-0049, migratie 0100). */
  betaalopdracht: { kenmerk: string; aanvraag: string; klaargezet_op: Date };
  inkomensdocument: InkomensdocumentTabel;
  teamlid: { team: string; medewerker: string; rol: string };
  medewerker: { id: string; weergavenaam: string };
  /** Wie ooit inlogde (AUD-018, migratie 0070). */
  ooit_ingelogd: { medewerker: string };
  /** De geschiedenis van migratie 0026; alleen de beheerrol leest ze (ADR-0035, BE-T2). */
  team_geschiedenis: Geschiedenisrij & { team: string; naam: string | null };
  teamlid_geschiedenis: Geschiedenisrij & { team: string; medewerker: string; rol: string };
  medewerker_geschiedenis: Geschiedenisrij & { medewerker: string; weergavenaam: string | null };
  /** De grond van de koppeling (R-006) alleen bij het toevoegen, in `vraagCorrectieAlsTestgegeven`. */
  betrokkenheid: { melding: string; persoon: string; rol: string; koppelgrond?: string; koppelherkomst?: string };
  verslag: { id: string; melding: string };
  verslagversie: {
    verslag: string;
    versie: number;
    verstrekt_op: string;
    verstrekt_aan: string;
    verstrekt_door: string;
  };
  document: {
    id: string;
    melding: string;
    soort: string;
    herkomst: string;
    onderwerp: string;
    mediatype: string;
    grootte: number;
    sha256: string;
    objectsleutel: string;
    objectversie: string;
    toegevoegd_door: string;
    toegevoegd_op: string;
  };
  documentvrijgave: { document: string; vrijgegeven_door: string; tijdstip: string };
  bericht: {
    id: string;
    persoon: string;
    melding: string | null;
    soort: string;
    inhoud: string;
    toegankelijk_op: string;
  };
  kennisgevingvoorkeur: { id: string; persoon: string; tijdstip: string };
  kennisgeving_opnieuw_instellen: { persoon: string; voorkeur: string | null; bericht: string; tijdstip: string };
  versieonderwerp: {
    verslag: string;
    versie: number;
    letter: string;
    inhoud: string | null;
    niet_van_toepassing_reden: string | null;
    herkomst: string | null;
  };
  herkomst: { id: string; soort: string };
  afwezigheid: { id: string; medewerker: string; van: string; tot_en_met: string };
  toewijzing: {
    melding: string;
    consulent: string | null;
    tijdstip: ColumnType<Date, string, never>;
    soort: string;
    reden: string | null;
    toelichting: string | null;
    actor: string;
  };
  persoon: {
    id: string;
    bsn: ColumnType<string | null, string | null | undefined, string | null>;
    bsn_herkomst: ColumnType<string | null, string | null | undefined, string | null>;
    voornamen: ColumnType<string | null, string | null | undefined, string | null>;
    achternaam: ColumnType<string | null, string | null | undefined, string | null>;
    geboortedatum: ColumnType<string | null, string | null | undefined, string | null>;
    postcode: ColumnType<string | null, string | null | undefined, string | null>;
    huisnummer: ColumnType<string | null, string | null | undefined, string | null>;
    gegevens_herkomst: string;
  };
  /** Migratie 0045 (R-037 van jeugd). */
  jeugdaanvraag: {
    id: string;
    zaaknummer: ColumnType<string, never, never>;
    team: string;
    weg: string;
    ontvangen_op: string;
    datum_van_ontvangst: string;
    voorziening: string;
    hulpvraag: string;
    instemming_portaal_op: string | null;
  };
  jeugdbevoegdheid: {
    id: string;
    ouder: string;
    jeugdige: string;
    aanvraag: string;
    handeling: string;
    bron: string;
    antwoord: string;
    uitkomst: string;
    tijdstip: string;
  };
  jeugdbetrokkenheid: {
    aanvraag: string;
    rol: string;
    persoon: string;
    koppelgrond: string;
    koppelherkomst: string;
  };
  verslagconcept: { verslag: string; bijgewerkt: string; bijgewerkt_door: string };
  /** Wie een voorziening levert, en met welk product (R-031; migratie 0032). */
  voorziening: { id: string; naam: string };
  aanbieder: { id: string; naam: string; agb_code: string };
  voorziening_product: { id: number; voorziening: string; aanbieder: string; geldt_van: string | null };
  conceptonderwerp: {
    verslag: string;
    letter: string;
    inhoud: string | null;
    niet_van_toepassing_reden: string | null;
    herkomst: string | null;
  };
  correctieverzoek: {
    id: string;
    verslag: string;
    versie: number;
    persoon: string;
    tekst: string;
    ingediend_op: string;
  };
  correctieafhandeling: {
    correctieverzoek: string;
    verslag: string;
    uitkomst: string;
    nieuwe_versie: number | null;
    uitleg: string | null;
    afgehandeld_door: string;
    tijdstip: string;
  };
  /** `aangemaakt` heeft een standaardwaarde (now()); een testgegeven zet een vast tijdstip. */
  taak: {
    id: string;
    soort: string;
    melding: string;
    correctieverzoek: string | null;
    persoon?: string;
    kandidaat?: string;
    aangemaakt?: string;
  };
  taakafhandeling: { taak: string; afgehandeld_door: string; tijdstip: string };
}

/** Wat elke geschiedenis van migratie 0026 heeft; `id` is een bigserial, dus een string. */
interface Geschiedenisrij {
  id: string;
  tijdstip: Date | null;
  soort: Geschiedenisregel['soort'];
  actor: string | null;
  actortype: string | null;
}

// Een stap die geen team noemt, legt de melding bij het standaardteam (ADR-0020); zo blijft werkvoorraad.feature
// ongewijzigd geldig.

// idleTimeoutMillis 0: verbindingen blijven open tot sluitDatabases. Tegen het cluster lopen ze
// door kubectl port-forward, en een verbinding die halverwege de run sluit, kan de hele
// port-forward laten vallen (scripts/cluster/specificaties.sh).
const databases = new Map<string, Kysely<Schema>>();
function database(gemeente: string): Kysely<Schema> {
  const bestaand = databases.get(gemeente);
  if (bestaand) return bestaand;
  const nieuw = new Kysely<Schema>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        host: omgeving('DB_HOST'),
        port: Number(omgeving('DB_PORT')),
        database: `gemeente_${gemeente}`,
        user: `app_${gemeente}`,
        password: omgeving(`APP_${gemeente.toUpperCase()}_PASSWORD`),
        max: 2,
        idleTimeoutMillis: 0,
      }),
    }),
  });
  databases.set(gemeente, nieuw);
  return nieuw;
}

const beheerdatabases = new Map<string, Kysely<Schema>>();
/** Ook voor de testgegevens van Jeugd (`jeugdtestgegevens.ts`): dezelfde verbindingen, dicht met `sluitDatabases`. */
export function alsBeheerder(gemeente: string): Kysely<Schema> {
  const bestaand = beheerdatabases.get(gemeente);
  if (bestaand) return bestaand;
  const nieuw = new Kysely<Schema>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        host: omgeving('DB_HOST'),
        port: Number(omgeving('DB_PORT')),
        database: `gemeente_${gemeente}`,
        user: omgeving('POSTGRES_ADMIN_USER'),
        password: omgeving('POSTGRES_ADMIN_PASSWORD'),
        max: 2,
        idleTimeoutMillis: 0,
      }),
    }),
  });
  beheerdatabases.set(gemeente, nieuw);
  return nieuw;
}

export async function sluitDatabases(): Promise<void> {
  await Promise.all([...databases.values(), ...beheerdatabases.values()].map((db) => db.destroy()));
  databases.clear();
  beheerdatabases.clear();
}

/**
 * Een verstrekt verslag bij een melding, als synthetisch testgegeven voor de toegankelijkheidscheck van
 * het portaal (ADR-0028): versie 1 met zeven ingevulde onderwerpen, verstrekt aan de cliënt. Als app-rol,
 * zoals de API het verstrekt; zonder auditregel, net als de andere testgegevens.
 */
export async function verstrekVerslagAlsTestgegeven(gemeente: string, melding: string): Promise<void> {
  const db = database(gemeentecode(gemeente));
  const cliënt = await db
    .selectFrom('betrokkenheid')
    .select('persoon')
    .where('melding', '=', melding)
    .where('rol', '=', 'cliënt')
    .executeTakeFirstOrThrow();
  const verslag = `V-${melding}`;
  await db.insertInto('verslag').values({ id: verslag, melding }).execute();
  await db
    .insertInto('verslagversie')
    .values({
      verslag,
      versie: 1,
      // Een vaste dag; de dag van verstrekken doet er voor de check niet toe (testen.md: geen systeemklok).
      verstrekt_op: '2026-10-26T09:00:00.000Z',
      verstrekt_aan: cliënt.persoon,
      verstrekt_door: 'testgegevens',
    })
    .execute();
  await db
    .insertInto('versieonderwerp')
    .values(
      ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((letter) => ({
        verslag,
        versie: 1,
        letter,
        inhoud: `Synthetisch: de uitkomst van het onderzoek voor onderwerp ${letter}.`,
        niet_van_toepassing_reden: null,
        herkomst: 'gesprek',
      })),
    )
    .execute();
}

/**
 * Een vrijgegeven document bij een melding, als synthetisch testgegeven voor de toegankelijkheidscheck van
 * het portaal (R-018): alleen de rij in de database, **zonder object in de objectopslag**. De check toetst
 * het scherm met de lijst en volgt de link niet; een echt object vraagt een S3-client in het testpakket of
 * een extra inlog (plan D4-2b). De objectsleutel zegt dat het een testgegeven is. Als app-rol, zonder
 * auditregel, net als de andere testgegevens.
 */
export async function deelDocumentAlsTestgegeven(gemeente: string, melding: string): Promise<void> {
  const db = database(gemeentecode(gemeente));
  const id = `DOC-${melding}`;
  await db
    .insertInto('document')
    .values({
      id,
      melding,
      soort: 'offerte',
      herkomst: 'externe partij',
      onderwerp: 'traplift',
      mediatype: 'application/pdf',
      grootte: 122_880,
      sha256: '0'.repeat(64),
      objectsleutel: `testgegeven-zonder-object-${melding}`,
      objectversie: 'testgegeven',
      toegevoegd_door: 'testgegevens',
      // Vaste tijdstippen (testen.md: geen systeemklok).
      toegevoegd_op: '2026-10-19T10:00:00.000Z',
    })
    .execute();
  await db
    .insertInto('documentvrijgave')
    .values({ document: id, vrijgegeven_door: 'testgegevens', tijdstip: '2026-10-30T10:00:00.000Z' })
    .execute();
}

/**
 * Het Jeugdteam waar een aanvraag voor jeugdhulp terechtkomt (R-037 van jeugd): zonder dat team weigert de API de
 * aanvraag (422). Als beheerrol en herhaalbaar; het team blijft staan, voor een volgende test die Jeugd nodig heeft.
 */
export async function stelJeugdteamInAlsTestgegeven(gemeente: string): Promise<void> {
  const db = alsBeheerder(gemeentecode(gemeente));
  await db
    .insertInto('team')
    .values({ id: 'jeugd', naam: 'Team Jeugd', domein: 'jeugd' })
    .onConflict((c) => c.column('id').doNothing())
    .execute();
  await db
    .updateTable('gemeente_instelling')
    .set({
      jeugdteam: 'jeugd',
      jeugd_verordening_artikel: `Verordening jeugdhulp ${gemeente} 2027 (synthetisch), art. 5`,
    })
    .execute();
}

/**
 * Een Jeugdteam van dit scenario met een teamleider en consulenten, en één aanvraag die nog aan niemand is toegewezen
 * (R-037 en R-041 van jeugd), als synthetisch testgegeven voor de toegankelijkheidscheck van de werkplek. Het kind en de
 * ouder zijn verzonnen personen zonder BSN. Als beheerrol in één transactie, met vaste datums (testen.md: geen
 * systeemklok) en zonder auditregel, net als de andere testgegevens. `ruimOp` haalt de lidmaatschappen weg; het team en
 * de aanvraag blijven staan, zoals bij de Wmo. Geeft het nummer van de aanvraag.
 */
export async function zetJeugdaanvraagKlaarAlsTestgegeven(
  team: string,
  gemeente: string,
  leden: Readonly<Record<string, 'jeugdteamleider' | 'jeugdconsulent'>>,
  /** Het begin van het nummer; een tweede aanvraag in dezelfde run heeft een eigen begin. */
  nummer = 'JA-axe',
): Promise<string> {
  legTeamVast(team, gemeente);
  const id = idVanTeam(team);
  const aanvraag = uniekId(nummer);
  const [herkomst, kind, ouder] = [randomUUID(), randomUUID(), randomUUID()];
  const teamleden = await Promise.all(
    Object.entries(leden).map(async ([naam, rol]) => ({ team: id, medewerker: await medewerkerId(naam), rol })),
  );
  await alsBeheerder(gemeentecode(gemeente))
    .transaction()
    .execute(async (trx) => {
      await trx
        .insertInto('team')
        .values({ id, naam: teamnaam(team), domein: 'jeugd' })
        .execute();
      await trx.insertInto('teamlid').values(teamleden).execute();
      await trx.insertInto('herkomst').values({ id: herkomst, soort: 'invoer' }).execute();
      await trx
        .insertInto('persoon')
        .values(
          [
            { id: kind, voornamen: 'Kai', geboortedatum: '2019-05-01' },
            { id: ouder, voornamen: 'Olga', geboortedatum: '1990-01-01' },
          ].map((p) => ({ ...p, achternaam: 'Synthetisch', gegevens_herkomst: herkomst })),
        )
        .execute();
      await trx
        .insertInto('jeugdaanvraag')
        .values({
          id: aanvraag,
          team: id,
          weg: 'portaal',
          ontvangen_op: '2026-11-02T09:15:00.000Z',
          datum_van_ontvangst: '2026-11-02',
          voorziening: 'jeugdhulp-ambulant',
          hulpvraag: 'Synthetische hulpvraag voor de toegankelijkheidscheck.',
          // Met instemming, zodat het scherm van de jeugdbesluitvormer de knop om vast te stellen toont (R-043). De check drukt
          // er niet op: zonder BSN kan de API de gezagsbron niet bevragen.
          instemming_portaal_op: '2026-11-02T09:15:00.000Z',
        })
        .execute();
      await trx
        .insertInto('jeugdbetrokkenheid')
        .values(
          [
            { rol: 'jeugdige', persoon: kind },
            { rol: 'aanvrager', persoon: ouder },
          ].map((b) => ({ ...b, aanvraag, koppelgrond: 'bsn', koppelherkomst: herkomst })),
        )
        .execute();
      // Twee ouders met gezag, zoals de API het bij het aanvragen vastlegt: zo is er iets over de andere ouder vast te leggen.
      await trx
        .insertInto('jeugdbevoegdheid')
        .values({
          id: randomUUID(),
          ouder,
          jeugdige: kind,
          aanvraag,
          handeling: 'aanvragen',
          bron: 'nagebootste gezagsbron',
          antwoord: 'gezamenlijk ouderlijk gezag',
          uitkomst: 'bevoegd',
          tijdstip: '2026-11-02T09:15:00.000Z',
        })
        .execute();
    });
  for (const naam of Object.keys(leden)) await geefMedewerkerEenNaamAlsTestgegeven(naam, `${naam} Synthetisch`);
  return aanvraag;
}

/**
 * Het aangeboden besluit van zo'n aanvraag is vastgesteld, en moet nog per post naar de ouder (R-043 van jeugd). Als testgegeven
 * voor de toegankelijkheidscheck: vaststellen via de API vraagt een ouder en een kind die de gezagsbron kent.
 */
export async function stelJeugdbesluitVastPerPostAlsTestgegeven(aanvraag: string, gemeente: string): Promise<void> {
  await sql`insert into jeugdbesluit (aanvraag, concept, inhoud, dagtekening, kanaal, bekendgemaakt_op, vastgesteld_door)
    select aanvraag, max(concept), '{}', '2026-11-27', 'post', null, 'u-testgegeven'
    from jeugdaanbieding where aanvraag = ${aanvraag} group by aanvraag`.execute(alsBeheerder(gemeentecode(gemeente)));
}

/**
 * Dat besluit is per post verstuurd, met een toewijzing waar nog geen bericht bij is omdat het
 * contactgegeven van de ouder beoordeeld moet worden (R-043 en R-044 van jeugd). Geen auditregel, net als de andere testgegevens.
 */
export async function maakJeugdbesluitBekendAlsTestgegeven(aanvraag: string, gemeente: string): Promise<void> {
  const toewijzing = randomUUID();
  const tijdstip = '2026-11-30T10:00:00.000Z';
  await alsBeheerder(gemeentecode(gemeente))
    .transaction()
    .execute(async (trx) => {
      await sql`insert into jeugdbesluit_verzending (aanvraag, verzonden_op, actor, tijdstip)
        values (${aanvraag}, '2026-11-30', 'u-testgegeven', ${tijdstip})`.execute(trx);
      await sql`insert into jeugdaanbiedertoewijzing (id, aanvraag, toewijzingsnummer, aanbieder, categorie, code, toegewezen_op,
          ingangsdatum, einddatum, omvang_volume, omvang_eenheid, omvang_frequentie)
        values (${toewijzing}, ${aanvraag}, nextval('jeugdtoewijzingsnummer_reeks'), 'aanbieder-vlietdorp', '45', 'VJ45',
          ${tijdstip}, '2027-02-01', '2027-07-31', 2, 'uur', 'per week')`.execute(trx);
      await sql`insert into jeugdtoewijzingstaak (toewijzing, reden, tijdstip)
        values (${toewijzing}, 'contactgegeven beoordelen', ${tijdstip})`.execute(trx);
    });
}

/** De aanvraag ligt bij deze jeugdconsulent (R-041 van jeugd), zonder de weg via de teamleider. */
export async function geefJeugdaanvraagAanAlsTestgegeven(
  aanvraag: string,
  gemeente: string,
  consulent: string,
): Promise<void> {
  await sql`insert into jeugdtoewijzing (aanvraag, nummer, consulent, actor, tijdstip)
    values (${aanvraag}, 1, ${await medewerkerId(consulent)}, 'u-testgegeven', '2026-11-03T09:00:00.000Z')`.execute(
    alsBeheerder(gemeentecode(gemeente)),
  );
}

/**
 * De ouder trok zo'n aanvraag in, en het dossier is dicht (R-049 van jeugd). Als testgegeven voor de toegankelijkheidscheck:
 * intrekken via de API vraagt een ouder en een kind die de gezagsbron kent. Geen auditregel, net als de andere testgegevens.
 */
export async function trekJeugdaanvraagInAlsTestgegeven(aanvraag: string, gemeente: string): Promise<void> {
  const tijdstip = '2026-11-10T10:00:00.000Z';
  await alsBeheerder(gemeentecode(gemeente))
    .transaction()
    .execute(async (trx) => {
      await sql`insert into jeugdintrekking (aanvraag, ingetrokken_op, weg, actor, tijdstip)
        values (${aanvraag}, '2026-11-09', 'telefoon', 'u-testgegeven', ${tijdstip})`.execute(trx);
      await sql`insert into jeugdsluiting (aanvraag, actor, tijdstip, retouren_gezien)
        values (${aanvraag}, 'u-testgegeven', ${tijdstip}, 0)`.execute(trx);
    });
}

/** Wat `zetGedeeldVerslagKlaar` erbij zet: alleen het verslag, een open correctieverzoek, of een verwerkt verzoek. */
type Correctie = { tekst: string; verwerkt: boolean } | undefined;

/** De inhoud van onderwerp a in versie 2, na een verwerkt correctieverzoek; de rest blijft gelijk. */
const ONDERWERP_A_IN_VERSIE_2 = 'Synthetisch: de inwoner woont samen; de partner doet nu de boodschappen.';

/**
 * Een gedeeld verslag bij een melding uit `wijsMeldingToe`, als synthetisch testgegeven voor de toegankelijkheidscheck
 * van de werkplek (W4 en de zaak, V4; R-014, R-017). Zo'n melding heeft geen cliënt; die komt erbij als persoon zonder
 * BSN en zonder naam. Dan versie 1 en het concept met dezelfde zeven onderwerpen, zoals de API ze bij delen schrijft.
 * Met een correctie ook het verzoek en de taak, zoals de API ze bij correctie vragen schrijft; is het verzoek verwerkt,
 * dan ook versie 2 met een ander onderwerp a, de afhandeling en de afgehandelde taak, en het concept gelijk aan versie 2,
 * zoals de API ze bij verwerken schrijft. Geen instemming met het portaal: de check deelt en verwerkt zelf niets (het
 * verslag verandert niet, 422). Als beheerrol in één transactie, met vaste tijdstippen (testen.md: geen systeemklok)
 * en zonder auditregel, net als de andere testgegevens. Geeft het ID van het verzoek, als er een is.
 */
async function zetGedeeldVerslagKlaar(
  gemeente: string,
  melding: string,
  correctie: Correctie,
): Promise<string | undefined> {
  const herkomst = randomUUID();
  const persoon = randomUUID();
  const verslag = `V-${melding}`;
  const correctieverzoek = correctie && `CV-${melding}`;
  const onderwerpen = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((letter) => ({
    verslag,
    letter,
    inhoud: `Synthetisch: de uitkomst van het onderzoek voor onderwerp ${letter}.`,
    niet_van_toepassing_reden: null,
    herkomst: 'gesprek',
  }));
  const naVerwerken = onderwerpen.map((o) => (o.letter === 'a' ? { ...o, inhoud: ONDERWERP_A_IN_VERSIE_2 } : o));
  const verwerkt = correctie?.verwerkt === true;
  await alsBeheerder(gemeentecode(gemeente))
    .transaction()
    .execute(async (trx) => {
      await trx.insertInto('herkomst').values({ id: herkomst, soort: 'invoer' }).execute();
      await trx
        .insertInto('persoon')
        .values({ id: persoon, bsn: null, bsn_herkomst: null, gegevens_herkomst: herkomst })
        .execute();
      await trx
        .insertInto('betrokkenheid')
        .values({ melding, persoon, rol: 'cliënt', koppelgrond: 'zonder BSN', koppelherkomst: herkomst })
        .execute();
      await trx.insertInto('verslag').values({ id: verslag, melding }).execute();
      await trx
        .insertInto('verslagversie')
        .values({
          verslag,
          versie: 1,
          verstrekt_op: '2026-11-12T10:15:00.000Z',
          verstrekt_aan: persoon,
          verstrekt_door: 'testgegevens',
        })
        .execute();
      await trx
        .insertInto('versieonderwerp')
        .values(onderwerpen.map((o) => ({ ...o, versie: 1 })))
        .execute();
      await trx
        .insertInto('verslagconcept')
        .values({
          verslag,
          bijgewerkt: verwerkt ? '2026-11-14T09:30:00.000Z' : '2026-11-12T10:15:00.000Z',
          bijgewerkt_door: 'testgegevens',
        })
        .execute();
      await trx
        .insertInto('conceptonderwerp')
        .values(verwerkt ? naVerwerken : onderwerpen)
        .execute();
      if (!correctie || !correctieverzoek) return;
      await trx
        .insertInto('correctieverzoek')
        .values({
          id: correctieverzoek,
          verslag,
          versie: 1,
          persoon,
          tekst: correctie.tekst,
          ingediend_op: '2026-11-13T08:40:00.000Z',
        })
        .execute();
      const taak = randomUUID();
      await trx.insertInto('taak').values({ id: taak, soort: 'correctieverzoek', melding, correctieverzoek }).execute();
      if (!verwerkt) return;
      await trx
        .insertInto('verslagversie')
        .values({
          verslag,
          versie: 2,
          verstrekt_op: '2026-11-14T09:30:00.000Z',
          verstrekt_aan: persoon,
          verstrekt_door: 'testgegevens',
        })
        .execute();
      await trx
        .insertInto('versieonderwerp')
        .values(naVerwerken.map((o) => ({ ...o, versie: 2 })))
        .execute();
      await trx
        .insertInto('correctieafhandeling')
        .values({
          correctieverzoek,
          verslag,
          uitkomst: 'verwerkt',
          nieuwe_versie: 2,
          uitleg: null,
          afgehandeld_door: 'testgegevens',
          tijdstip: '2026-11-14T09:30:00.000Z',
        })
        .execute();
      await trx
        .insertInto('taakafhandeling')
        .values({ taak, afgehandeld_door: 'testgegevens', tijdstip: '2026-11-14T09:30:00.000Z' })
        .execute();
    });
  return correctieverzoek;
}

/** Een gedeeld verslag, versie 1, zonder correctieverzoek (zie `zetGedeeldVerslagKlaar`). */
export async function deelVerslagAlsTestgegeven(gemeente: string, melding: string): Promise<void> {
  await zetGedeeldVerslagKlaar(gemeente, melding, undefined);
}

/** Een gedeeld verslag met een open correctieverzoek (zie `zetGedeeldVerslagKlaar`). Geeft het ID van het verzoek. */
export async function vraagCorrectieAlsTestgegeven(gemeente: string, melding: string, tekst: string): Promise<string> {
  const id = await zetGedeeldVerslagKlaar(gemeente, melding, { tekst, verwerkt: false });
  if (id === undefined) throw new Error('Geen correctieverzoek klaargezet');
  return id;
}

/**
 * Een gedeeld verslag met een correctieverzoek dat is verwerkt in versie 2, met een ander onderwerp a (zie
 * `zetGedeeldVerslagKlaar`): het blok met de verschillen (#273) heeft dan iets te vergelijken.
 */
export async function verwerkCorrectieAlsTestgegeven(gemeente: string, melding: string, tekst: string): Promise<void> {
  await zetGedeeldVerslagKlaar(gemeente, melding, { tekst, verwerkt: true });
}

/** Hoe de consulent een correctieverzoek afhandelde (R-017). */
export type Correctieafhandeling = { uitkomst: 'verwerkt' } | { uitkomst: 'niet overgenomen'; uitleg: string };

/**
 * Een correctieverzoek dat een inwoner in de check vroeg, afgehandeld als synthetisch testgegeven voor de
 * toegankelijkheidscheck van het portaal (R-017): verwerken en niet overnemen vragen een consulent en een tweede inlog,
 * die tegen de inloglimiet van de BFF kan lopen. Zoals de API het schrijft: de afhandeling en de afgehandelde taak, en
 * bij verwerken een nieuwe versie, met een ander onderwerp a en verder gelijk aan de laatste. Het tijdstip is een uur na
 * het verzoek, uit de database en niet van de klok (testen.md). Als beheerrol in één transactie, zonder auditregel, net
 * als de andere testgegevens.
 */
export async function handelCorrectieAfAlsTestgegeven(
  gemeente: string,
  correctieverzoek: string,
  afhandeling: Correctieafhandeling,
): Promise<void> {
  await alsBeheerder(gemeentecode(gemeente))
    .transaction()
    .execute(async (trx) => {
      const verzoek = await trx
        .selectFrom('correctieverzoek')
        .select(['verslag', 'persoon', 'ingediend_op'])
        .where('id', '=', correctieverzoek)
        .executeTakeFirstOrThrow();
      const tijdstip = new Date(new Date(verzoek.ingediend_op).getTime() + 60 * 60 * 1000).toISOString();
      let nieuweVersie: number | null = null;
      if (afhandeling.uitkomst === 'verwerkt') {
        const laatste = await trx
          .selectFrom('verslagversie')
          .select('versie')
          .where('verslag', '=', verzoek.verslag)
          .orderBy('versie', 'desc')
          .executeTakeFirstOrThrow();
        nieuweVersie = laatste.versie + 1;
        const onderwerpen = await trx
          .selectFrom('versieonderwerp')
          .select(['letter', 'inhoud', 'niet_van_toepassing_reden', 'herkomst'])
          .where('verslag', '=', verzoek.verslag)
          .where('versie', '=', laatste.versie)
          .execute();
        await trx
          .insertInto('verslagversie')
          .values({
            verslag: verzoek.verslag,
            versie: nieuweVersie,
            verstrekt_op: tijdstip,
            verstrekt_aan: verzoek.persoon,
            verstrekt_door: 'testgegevens',
          })
          .execute();
        await trx
          .insertInto('versieonderwerp')
          .values(
            onderwerpen.map((o) => ({
              ...o,
              verslag: verzoek.verslag,
              versie: nieuweVersie ?? 0,
              inhoud: o.letter === 'a' ? `Synthetisch: aangepast na de correctie, versie ${nieuweVersie}.` : o.inhoud,
            })),
          )
          .execute();
      }
      await trx
        .insertInto('correctieafhandeling')
        .values({
          correctieverzoek,
          verslag: verzoek.verslag,
          uitkomst: afhandeling.uitkomst,
          nieuwe_versie: nieuweVersie,
          uitleg: afhandeling.uitkomst === 'niet overgenomen' ? afhandeling.uitleg : null,
          afgehandeld_door: 'testgegevens',
          tijdstip,
        })
        .execute();
      const taak = await trx
        .selectFrom('taak')
        .select('id')
        .where('correctieverzoek', '=', correctieverzoek)
        .executeTakeFirstOrThrow();
      await trx
        .insertInto('taakafhandeling')
        .values({ taak: taak.id, afgehandeld_door: 'testgegevens', tijdstip })
        .execute();
    });
}

/**
 * Een taak `overdracht` bij een melding uit `wijsMeldingToe`, als synthetisch testgegeven voor de
 * toegankelijkheidscheck van de werkplek (Mijn taken, W7): zoals de API haar bij herverdelen schrijft (R-010), open,
 * van wie de melding nu heeft (ADR-0029). Een vast tijdstip (testen.md: geen systeemklok), zonder auditregel, net als
 * de andere testgegevens. De check handelt haar zelf af, zodat ze niet openblijft (LES-0011).
 */
export async function legOverdrachtVastAlsTestgegeven(gemeente: string, melding: string): Promise<void> {
  await alsBeheerder(gemeentecode(gemeente))
    .insertInto('taak')
    .values({
      id: randomUUID(),
      soort: 'overdracht',
      melding,
      correctieverzoek: null,
      aangemaakt: '2026-11-13T14:05:00.000Z',
    })
    .execute();
}

/**
 * Voor de toegankelijkheidscheck van de werkplek (de taak `retourbericht` en de kaart "Toewijzing aan de aanbieder",
 * R-031 tot en met R-033): laat de nagebootste keten de berichten van de aanvraag bij deze melding afkeuren. Zo maakt
 * de ketenverzender na het bekendmaken een taak `retourbericht` (R-032). Als beheerrol: alleen die schrijft de
 * aanwijzing (migratie 0033). Geeft false als de melding geen aanvraag heeft.
 */
export async function laatDeKetenAfkeurenAlsTestgegeven(gemeente: string, melding: string): Promise<boolean> {
  const gezet = await sql`
    insert into nagebootste_keten_aanwijzing (aanvraag, gedrag)
    select a.id, 'afkeuren' from aanvraag a where a.melding = ${melding}
    on conflict (aanvraag) do update set gedrag = excluded.gedrag`.execute(alsBeheerder(gemeentecode(gemeente)));
  return (gezet.numAffectedRows ?? 0n) > 0n;
}

/**
 * Wacht tot de ketenverzender een open taak `retourbericht` bij deze melding maakte, hoogstens `wachtMs`. Geeft false
 * als ze er dan nog niet is: de verzender draait niet naast de check, of de keten keurde niet af.
 */
export async function wachtOpRetourtaakAlsTestgegeven(
  gemeente: string,
  melding: string,
  wachtMs: number,
): Promise<boolean> {
  const tot = Date.now() + wachtMs;
  for (;;) {
    const { rows } = await sql<{ aantal: string }>`
      select count(*) as aantal from taak k
      where k.melding = ${melding} and k.soort = 'retourbericht'
        and not exists (select 1 from taakafhandeling h where h.taak = k.id)`.execute(
      alsBeheerder(gemeentecode(gemeente)),
    );
    if (Number(rows[0]?.aantal ?? 0) > 0) return true;
    if (Date.now() >= tot) return false;
    await new Promise((klaar) => setTimeout(klaar, 250));
  }
}

/**
 * Een inwoner die de gemeente kent, als synthetisch testgegeven voor de toegankelijkheidscheck van de werkplek (het
 * contactmoment, R-019): een persoon met dit BSN, zoals de API hem schrijft als hij meldt. Alleen het BSN van een
 * testinwoner uit de gesimuleerde BRP (ADR-0025): registreren als melding koppelt de cliënt via die BRP (R-006). Kent de
 * gemeente hem al, bijvoorbeeld uit een eerdere run of een specificatie, dan blijft het zo (LES-0011). Als beheerrol,
 * zonder auditregel, net als de andere testgegevens.
 */
export async function kenInwonerAlsTestgegeven(gemeente: string, bsn: string): Promise<void> {
  const herkomst = randomUUID();
  await alsBeheerder(gemeentecode(gemeente))
    .transaction()
    .execute(async (trx) => {
      const bekend = await trx.selectFrom('persoon').select('id').where('bsn', '=', bsn).executeTakeFirst();
      if (bekend) return;
      await trx.insertInto('herkomst').values({ id: herkomst, soort: 'brp' }).execute();
      await trx
        .insertInto('persoon')
        .values({ id: randomUUID(), bsn, bsn_herkomst: herkomst, ...brpGegevensBij(bsn), gegevens_herkomst: herkomst })
        .execute();
    });
}

/**
 * De meldingen die aan deze medewerker zijn toegewezen, in elke status. Voor een check die een lege werkvoorraad wil
 * tonen: die toetst eerst dat er niets is, in plaats van erop te rekenen (LES-0011).
 */
export async function meldingenToegewezenAan(medewerker: string): Promise<readonly string[]> {
  const rijen = await alsBeheerder(gemeenteVan(medewerker))
    .selectFrom('melding')
    .select('id')
    .where('toegewezen_aan', '=', await medewerkerId(medewerker))
    .execute();
  return rijen.map((r) => r.id);
}

/**
 * Wat een herstel uit een back-up doet bij een inwoner van wie de voorkeur na de back-up veranderde (KG9; ADR-0031,
 * aanvulling 2026-11-14): een bericht en een markering bij de laatste voorkeur. Als synthetisch testgegeven voor de
 * toegankelijkheidscheck van het portaal, als beheerrol zoals het herstel; zonder auditregel, net als de andere
 * testgegevens. De persoon is de cliënt van de melding. Geeft een functie die de markering weer weghaalt, zodat de
 * check geen blijvende toestand achterlaat (LES-0011); het bericht blijft staan, zoals elk bericht.
 */
export async function vraagVoorkeurOpnieuwAlsTestgegeven(
  gemeente: string,
  melding: string,
): Promise<() => Promise<void>> {
  const code = gemeentecode(gemeente);
  const db = alsBeheerder(code);
  const { persoon } = await db
    .selectFrom('betrokkenheid')
    .select('persoon')
    .where('melding', '=', melding)
    .where('rol', '=', 'cliënt')
    .executeTakeFirstOrThrow();
  const laatste = await db
    .selectFrom('kennisgevingvoorkeur')
    .select('id')
    .where('persoon', '=', persoon)
    .orderBy('tijdstip', 'desc')
    .orderBy('id', 'desc')
    .executeTakeFirst();
  const bericht = `B-HERSTEL-${melding}`;
  // Vaste tijdstippen (testen.md: geen systeemklok).
  await db
    .insertInto('bericht')
    .values({
      id: bericht,
      persoon,
      melding: null,
      soort: 'voorkeur opnieuw instellen',
      inhoud: JSON.stringify({
        tekst:
          'We hebben een back-up teruggezet. Uw keuze voor e-mail is daardoor misschien niet meer juist. ' +
          'Stel die opnieuw in onder Berichten, bij "E-mail als er een bericht klaarstaat". ' +
          'Tot u dat doet, sturen we u geen e-mail als er een nieuw bericht voor u klaarstaat.',
      }),
      toegankelijk_op: '2026-11-14T10:00:00.000Z',
    })
    .execute();
  await db
    .insertInto('kennisgeving_opnieuw_instellen')
    .values({ persoon, voorkeur: laatste?.id ?? null, bericht, tijdstip: '2026-11-14T10:00:00.000Z' })
    .execute();
  return async () => {
    await db.deleteFrom('kennisgeving_opnieuw_instellen').where('bericht', '=', bericht).execute();
  };
}

/**
 * Een hulpvraag bij een melding uit `wijsMeldingToe`, als synthetisch testgegeven voor de toegankelijkheidscheck
 * van de werkplek (de zaak, W2): zo'n melding heeft er geen. Als beheerrol: de app-rol mag van een melding alleen
 * de status en de toewijzing wijzigen (migratie 0007). Zonder auditregel, net als de andere testgegevens.
 */
export async function legHulpvraagVastAlsTestgegeven(
  gemeente: string,
  melding: string,
  hulpvraag: string,
): Promise<void> {
  const gewijzigd = await alsBeheerder(gemeentecode(gemeente))
    .updateTable('melding')
    .set({ hulpvraag })
    .where('id', '=', uniekId(melding))
    .executeTakeFirst();
  if (gewijzigd.numUpdatedRows !== 1n) throw new Error(`${melding} bestaat niet in ${gemeente}`);
}

export const medewerkerId = (medewerker: string): Promise<string> =>
  gebruikerId(gemeenteVan(medewerker), gebruikersnaam(medewerker));

/**
 * Een medewerker met een weergavenaam (ADR-0034), zoals een teamleider die in de keuzelijst ziet. Alleen synthetische
 * namen, zoals in de realms ("Fatima Synthetisch"). Als beheerrol: de app-rol mag de tabel alleen lezen (migratie
 * 0020). Bestaat de medewerker al, dan krijgt hij deze naam; zo hangt de uitkomst niet af van een eerdere run of de
 * demo (LES-0011). Zonder auditregel, net als de andere testgegevens.
 */
export async function geefMedewerkerEenNaamAlsTestgegeven(medewerker: string, weergavenaam: string): Promise<void> {
  if (!/Synthetisch/.test(weergavenaam)) throw new Error(`Alleen synthetische namen als testgegeven: ${weergavenaam}`);
  await alsBeheerder(gemeenteVan(medewerker))
    .insertInto('medewerker')
    .values({ id: await medewerkerId(medewerker), weergavenaam })
    .onConflict((oc) => oc.column('id').doUpdateSet({ weergavenaam }))
    .execute();
}

/**
 * Wat een scenario aan het portaalteam (het standaardteam) verandert; ruimOp haalt precies dit weer weg, ook na een
 * fout (LES-0011). Een lidmaatschap dat er al was, zoals in de demo van pnpm lokaal, blijft staan.
 * `teamleden`: elk lidmaatschap van een testteam uit `wordtLid`. ruimOp haalt alleen het lidmaatschap weg; team en
 * meldingen blijven, want daar kunnen auditregels, een verslag of een document met Object Lock aan hangen. Zo groeit
 * de teamwerkvoorraad van Tara niet in een omgeving die blijft staan (#275).
 */
const tijdelijk = {
  /** Welke verdeelregel voor het standaardteam gold vóór de eerste van dit scenario. */
  regels: [] as { gemeente: string; was: GeldendeRegel | undefined }[],
  leden: [] as { gemeente: string; medewerker: string }[],
  hulpmeldingen: [] as { gemeente: string; id: string }[],
  afwezigheden: [] as { gemeente: string; id: string }[],
  /** Wat een teamleider in dit scenario zelf voor deze medewerker vastlegde: alles behalve wat er al was (AUD-069). */
  afwezigen: [] as { gemeente: string; medewerker: string; behalve: readonly string[] }[],
  /** Wie voor dit scenario nog nooit inlogde, en daarna weer wel (AUD-018). */
  nooitIngelogd: [] as { gemeente: string; medewerker: string }[],
  teamleden: [] as { gemeente: string; team: string; medewerker: string }[],
  /** Wat de wijk van een inwoner weer terugzet (R-081 en R-082). */
  wijken: [] as (() => Promise<void>)[],
  /** Wat het tellen van het gebruik weer terugzet, en de consulenten die daarvoor meetelden (R-087). */
  gebruik: [] as (() => Promise<void>)[],
  /** Bij welke aanbieder een voorziening hoorde vóór dit scenario (R-031). */
  aanbieders: [] as { gemeente: string; voorziening: string; was: string }[],
};

/** Het team van de consulenten die alleen meetellen (R-087); het blijft staan, zonder leden. */
const GEBRUIKTEAM = 'gebruik-scenario';
/** Vanaf zoveel medewerkers met een rol telt de werkplek mee (`MINSTENS_MEDEWERKERS` in apps/api/src/gebruik/domain/gebruik.ts). */
const GENOEG_MEDEWERKERS = 5;

async function ruimDeTeamledenOp(): Promise<void> {
  for (const { gemeente, team, medewerker } of tijdelijk.teamleden.splice(0)) {
    await alsBeheerder(gemeente)
      .deleteFrom('teamlid')
      .where('team', '=', team)
      .where('medewerker', '=', medewerker)
      .execute();
  }
}

/**
 * Elk lidmaatschap van een team van dit scenario, ook wat een beheerder via de API toevoegde (beheer.feature): zo
 * blijft er geen lidmaatschap achter (de omgevingstest telt ze). Het team zelf blijft, met zijn geschiedenis; een team
 * opheffen kan niet (BH3).
 */
async function ruimDeTeamsVanHetScenarioOp(): Promise<void> {
  for (const { gemeente, id } of teamsVanHetScenario()) {
    await alsBeheerder(gemeente).deleteFrom('teamlid').where('team', '=', id).execute();
  }
}

/** De aanbieder die een scenario kiest. Hij blijft staan: een aanbieder met een product gaat niet weg (migratie 0119). */
const ANDERE_AANBIEDER = { id: 'aanbieder-scenario', naam: 'Aanbieder Scenario (synthetisch)', agb_code: '00000098' };

/** Een product verandert nooit: dit is een nieuwe rij met hetzelfde product bij een andere aanbieder, en de laatste telt (migratie 0119). */
const geefVoorzieningAan = (db: Kysely<Schema>, voorziening: string, aanbieder: string) =>
  sql`insert into voorziening_product (voorziening, aanbieder, categorie, code, laatste_dag)
    select voorziening, ${aanbieder}, categorie, code, laatste_dag from voorziening_product
    where voorziening = ${voorziening} and geldt_van is null order by id desc limit 1`.execute(db);

/** Zet elke voorziening terug bij de aanbieder die ze vóór het scenario had. */
async function herstelDeAanbieders(): Promise<void> {
  for (const { gemeente, voorziening, was } of tijdelijk.aanbieders.splice(0).reverse()) {
    await geefVoorzieningAan(alsBeheerder(gemeente), voorziening, was);
  }
}

/** Wat dit scenario voor een latere dag vastlegde en nog gepland staat, gaat niet door (R-074). Weghalen kan niet: de tabel groeit alleen. */
async function trekDeGeplandeOndertekeningenIn(): Promise<void> {
  for (const { gemeente, dag } of geplandeOndertekeningen.splice(0)) {
    // Wat al inging, is niet in te trekken: een geweigerde poging voor gisteren kan rond middernacht een rij van een ander scenario treffen.
    if (dag <= vandaagInNederland()) continue;
    const db = alsBeheerder(gemeente);
    const laatste = await db
      .selectFrom('ondertekening')
      .select('ingetrokken')
      .where('domein', '=', 'wmo')
      .where('geldt_van', '=', dag)
      .orderBy('id', 'desc')
      .limit(1)
      .executeTakeFirst();
    if (laatste === undefined || laatste.ingetrokken) continue;
    await db
      .insertInto('ondertekening')
      .values({ domein: 'wmo', geldt_van: dag, functie: null, mandaatbesluit: null, ingetrokken: true })
      .execute();
  }
}

/** Een verdeelregel die dit scenario voor een latere dag vastlegde, gaat niet door (R-076). Het team zelf blijft staan. */
async function trekDeGeplandeVerdeelregelsIn(): Promise<void> {
  for (const { gemeente, id } of teamsVanHetScenario()) {
    await sql`insert into verdeelregel (id, versie, team, soort, geldt_van, ingetrokken)
      select r.id, (select max(versie) from verdeelregel where team = r.team) + row_number() over (order by r.geldt_van),
        r.team, 'geen', r.geldt_van, true
      from (select distinct on (geldt_van) * from verdeelregel where team = ${id} order by geldt_van, versie desc) r
      where r.geldt_van > ${vandaagInNederland()}::date and not r.ingetrokken`.execute(alsBeheerder(gemeente));
  }
}

/**
 * De signaalgrens van het onderzoek (R-077): wat gepland staat, gaat niet door, en vandaag geldt weer wat er vóór vandaag gold. Weghalen kan niet; het
 * is een nieuwe rij. Zonder eerdere rij zijn het de 14 dagen uit `signaalgrens/domain/signaalgrens.ts`.
 */
async function zetDeSignaalgrensTerug(): Promise<void> {
  for (const gemeente of gewijzigdeSignaalgrenzen) {
    const vandaag = sql`${vandaagInNederland()}::date`;
    await sql`with laatste as (select distinct on (geldt_van) * from signaalgrens where termijn = 'wmo-onderzoek' order by geldt_van, id desc),
      eerder as (select coalesce(
        (select dagen from laatste where geldt_van < ${vandaag} and dagen is not null order by geldt_van desc limit 1), 14) as dagen)
      insert into signaalgrens (termijn, geldt_van, dagen)
      select 'wmo-onderzoek', l.geldt_van, case when l.geldt_van = ${vandaag} then e.dagen end from laatste l, eerder e
      where l.dagen is not null and (l.geldt_van > ${vandaag} or l.geldt_van = ${vandaag} and l.dagen <> e.dagen)`.execute(
      alsBeheerder(gemeente),
    );
  }
  gewijzigdeSignaalgrenzen.clear();
}

/**
 * De controles (R-078): wat gepland staat, gaat niet door, en vandaag geldt weer wat er vóór het scenario gold. Weghalen kan niet; het is een nieuwe rij,
 * als beheerrol, want een beheerder zet een controle niet uit. Dat kan ook een rij van vandaag zijn: van migratie 0122 of van een eerder scenario.
 */
async function zetDeControlesTerug(): Promise<void> {
  for (const { gemeente, controle, dag } of gewijzigdeControles.splice(0).reverse()) {
    const ervoor = sql`coalesce((select aan from controle where controle = ${controle} and geldt_van <= ${dag}::date and aan is not null
      order by geldt_van desc, id desc offset 1 limit 1), true)`;
    await sql`insert into controle (controle, geldt_van, aan)
      values (${controle}, ${dag}::date, ${dag > vandaagInNederland() ? sql`null` : ervoor})`.execute(
      alsBeheerder(gemeente),
    );
  }
}

/**
 * De voorstellen (R-079 en R-080), als beheerrol: wat nog openstaat, is ingetrokken, en een controle die is goedgekeurd maar nog niet geldt, gaat niet door.
 * Weghalen kan niet. Goedgekeurd beleid blijft dus staan: het geldt voor één maand die nog komt, en geen ander scenario rekent daarmee.
 */
async function handelDeVoorstellenAf(): Promise<void> {
  for (const { gemeente, controle, dag } of gedaneVoorstellen.splice(0)) {
    const db = alsBeheerder(gemeente);
    await sql`insert into voorstel_afhandeling (voorstel, uitkomst)
      select v.id, 'ingetrokken' from voorstel v left join voorstel_afhandeling a on a.voorstel = v.id
      where v.controle is not distinct from ${controle}::text and v.geldt_van = ${dag}::date and a.voorstel is null`.execute(
      db,
    );
    if (controle === null) continue;
    await sql`insert into controle (controle, geldt_van, aan)
      select l.controle, l.geldt_van, null from (select * from controle where controle = ${controle} and geldt_van = ${dag}::date order by id desc limit 1) l
      where l.voorstel is not null and l.geldt_van > ${vandaagInNederland()}::date`.execute(db);
  }
}

/**
 * Een open voorstel van deze beheerder om een controle uit te zetten, voor de toegankelijkheidscheck van de goedkeurder (R-079). Staat er al een open,
 * dan blijft dat staan (LES-0011).
 */
export async function doeVoorstelAlsTestgegeven(beheerder: string, controle: string, dag: string): Promise<void> {
  const gemeente = gemeenteVan(beheerder);
  const actor = await gebruikerId(gemeente, gebruikersnaam(beheerder));
  await alsBeheerder(gemeente)
    .transaction()
    .execute(async (trx) => {
      await sql`select set_config('uitvoeringsplatform.actor', ${actor}, true),
        set_config('uitvoeringsplatform.doel', 'inrichting beheren', true)`.execute(trx);
      await sql`insert into voorstel (controle, soort, geldt_van, waarom, versie)
        select ${controle}, 'uitzetten', ${dag}::date, 'De afspraak hierover verandert (synthetisch).',
          (select coalesce(max(id), 0) from controle where controle = ${controle})
        where not exists (select 1 from voorstel v left join voorstel_afhandeling a on a.voorstel = v.id
          where v.controle = ${controle} and a.voorstel is null)`.execute(trx);
    });
  gedaneVoorstellen.push({ gemeente, controle, dag });
}

/** Wat dit scenario met het aanbod deed (R-075): wat gepland staat gaat niet door, en een aanbieder zonder product gaat weer weg. */
async function herstelHetAanbod(): Promise<void> {
  for (const { gemeente, voorziening, dag } of geplandeProducten.splice(0)) {
    // Alleen als de laatste vastlegging voor die dag nog staat: het scenario kan haar zelf al hebben ingetrokken.
    await sql`insert into voorziening_product (voorziening, aanbieder, categorie, code, geldt_van, ingetrokken)
      select voorziening, aanbieder, categorie, code, geldt_van, true from (
        select p.* from voorziening_product p join voorziening v on v.id = p.voorziening
        where v.naam = ${voorziening} and p.geldt_van = ${dag}::date order by p.id desc limit 1) laatste
      where not ingetrokken`.execute(alsBeheerder(gemeente));
  }
  for (const { gemeente, agbCode } of nieuweAanbieders.splice(0)) {
    await alsBeheerder(gemeente).deleteFrom('aanbieder').where('agb_code', '=', agbCode).execute();
  }
}

/**
 * Wie een regel in de geschiedenis schreef, of wie er lid werd: een naam uit de specificatie, "het beheer" (de
 * beheerrol, zoals de testgegevens) of "een ander". Alleen de medewerkers en inwoners die het scenario noemt.
 */
async function naamBijId(id: string | null, actortype: string | null): Promise<string> {
  if (actortype === 'beheer') return 'het beheer';
  if (id === null) return 'niemand';
  for (const naam of bekendeGebruikers()) if ((await medewerkerId(naam)) === id) return naam;
  return 'een ander';
}

/** De gemeenten van de omgeving, in kleine letters (GEMEENTEN). */
const gemeenten = (): string[] =>
  omgeving('GEMEENTEN')
    .split(',')
    .map((g) => g.trim())
    .filter((g) => g.length > 0);

/** De gemeente waarin een medewerker staat; een nieuwe medewerker kent de driver alleen bij zijn ID. */
async function gemeenteVanMedewerkerId(id: string): Promise<string> {
  for (const gemeente of gemeenten()) {
    const rij = await alsBeheerder(gemeente)
      .selectFrom('medewerker')
      .select('id')
      .where('id', '=', id)
      .executeTakeFirst();
    if (rij) return gemeente;
  }
  throw new Error('De medewerker bestaat in geen gemeente');
}

async function ruimHetPortaalteamOp(): Promise<void> {
  for (const zetTerug of tijdelijk.wijken.splice(0).reverse()) await zetTerug();
  for (const zetTerug of tijdelijk.gebruik.splice(0).reverse()) await zetTerug();
  // Een regel die een melding toewees, gaat niet meer weg (AUD-097). Wat ervoor gold, komt terug als nieuwe versie.
  for (const { gemeente, was } of tijdelijk.regels.splice(0)) {
    await zetRegelTerug(alsBeheerder(gemeente), STANDAARDTEAM, was);
  }
  for (const { gemeente, medewerker } of tijdelijk.leden.splice(0)) {
    await alsBeheerder(gemeente)
      .deleteFrom('teamlid')
      .where('team', '=', STANDAARDTEAM)
      .where('medewerker', '=', medewerker)
      .execute();
  }
  for (const { gemeente, id } of tijdelijk.hulpmeldingen.splice(0)) {
    await alsBeheerder(gemeente).deleteFrom('melding').where('id', '=', id).execute();
  }
  for (const { gemeente, medewerker } of tijdelijk.nooitIngelogd.splice(0)) await logdeOoitIn(gemeente, medewerker);
  for (const { gemeente, id } of tijdelijk.afwezigheden.splice(0)) {
    await alsBeheerder(gemeente).deleteFrom('afwezigheid').where('id', '=', id).execute();
  }
  for (const { gemeente, medewerker, behalve } of tijdelijk.afwezigen.splice(0)) {
    await alsBeheerder(gemeente)
      .deleteFrom('afwezigheid')
      .where('medewerker', '=', medewerker)
      .$if(behalve.length > 0, (qb) => qb.where('id', 'not in', behalve))
      .execute();
  }
}

/** De consulenten in het portaalteam van de gemeente, bij hun ID. */
const consulentenInHetPortaalteam = async (gemeente: string): Promise<readonly string[]> =>
  (
    await alsBeheerder(gemeente)
      .selectFrom('teamlid')
      .select('medewerker')
      .where('team', '=', STANDAARDTEAM)
      .where('rol', '=', 'consulent')
      .execute()
  ).map((r) => r.medewerker);

/** Vandaag in Nederland (JJJJ-MM-DD): de dag waarop de API bij het verdelen rekent (ADR-0015). */
const vandaagInNederland = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date());

/** Afwezig vandaag, voor de duur van het scenario. */
async function afwezigVandaag(gemeente: string, medewerker: string): Promise<void> {
  const id = randomUUID();
  const vandaag = vandaagInNederland();
  await alsBeheerder(gemeente)
    .insertInto('afwezigheid')
    .values({ id, medewerker, van: vandaag, tot_en_met: vandaag })
    .execute();
  tijdelijk.afwezigheden.push({ gemeente, id });
}

async function logdeOoitIn(gemeente: string, medewerker: string): Promise<void> {
  await alsBeheerder(gemeente)
    .insertInto('ooit_ingelogd')
    .values({ medewerker })
    .onConflict((oc) => oc.doNothing())
    .execute();
}

/** Lid van het portaalteam, alleen als dat nog niet zo was; alleen dan ruimt ruimOp het op. */
async function lidVanHetPortaalteam(gemeente: string, medewerker: string, rol: Teamrol): Promise<void> {
  const db = alsBeheerder(gemeente);
  // Alleen wie ooit inlogde, krijgt een melding (AUD-018). De tests melden aan zonder `GET /ik`, en de synthetische collega nooit.
  await logdeOoitIn(gemeente, medewerker);
  const bestaand = await db
    .selectFrom('teamlid')
    .select('rol')
    .where('team', '=', STANDAARDTEAM)
    .where('medewerker', '=', medewerker)
    .executeTakeFirst();
  if (bestaand) {
    if (bestaand.rol !== rol) throw new Error(`${medewerker} is al ${bestaand.rol} van het portaalteam in ${gemeente}`);
    return;
  }
  await db.insertInto('teamlid').values({ team: STANDAARDTEAM, medewerker, rol }).execute();
  tijdelijk.leden.push({ gemeente, medewerker });
}

/**
 * Open meldingen in het portaalteam die aan deze consulent zijn toegewezen: de telling van C-R02. Een gesloten zaak telt niet mee (R-092 van
 * wmo-aanvraag), ook niet als een ander scenario haar achterliet.
 */
const openInHetPortaalteam = async (gemeente: string, consulent: string): Promise<number> =>
  (
    await alsBeheerder(gemeente)
      .selectFrom('melding')
      .select('id')
      .where('team', '=', STANDAARDTEAM)
      .where('toegewezen_aan', '=', consulent)
      .where('status', '<>', 'afgerond')
      .where(sql<boolean>`not exists (select 1 from gesloten_melding g where g.melding = melding.id)`)
      .execute()
  ).length;

/** Het objecttype van de auditregel die een domein schrijft als de inwoner zijn raadplegingen opent (ADR-0036, ADR-0050). */
const EIGEN_RAADPLEGINGEN = {
  wmo: 'raadplegingen',
  inkomen: 'inkomensraadplegingen',
  jeugd: 'jeugdraadplegingen',
} as const;

export class BeheerTestgegevensViaDeDatabase extends BeheerTestgegevens {
  async gemeentenBestaan(gemeenten: readonly string[]): Promise<void> {
    const bekend = omgeving('GEMEENTEN')
      .split(',')
      .map((g) => g.trim());
    const onbekend = gemeenten.map(gemeentecode).filter((g) => !bekend.includes(g));
    if (onbekend.length > 0) throw new Error(`Gemeente(n) niet ingericht: ${onbekend.join(', ')}`);
  }

  async consulentWerktVoor(consulent: string, gemeente: string): Promise<void> {
    legVast(consulent, gemeente);
  }

  gemeenteVan(consulent: string): string {
    return gemeenteVan(consulent);
  }

  async wijsMeldingToe(gemeente: string, melding: string, meldingsdatum: string, consulent: string): Promise<void> {
    const code = gemeentecode(gemeente);
    const consulentId = await gebruikerId(gemeenteVan(consulent), gebruikersnaam(consulent));
    await database(code)
      .insertInto('melding')
      .values({ id: uniekId(melding), meldingsdatum, toegewezen_aan: consulentId, team: STANDAARDTEAM })
      .execute();
  }

  // Het voorbereiden van een zaak (R-011, R-013; zaak-voorbereiden.feature), als testgegevens: de API kent geen
  // afgeronde melding en zet het tijdstip van verstrekken met de echte klok (ADR-0015). Als beheerrol, zonder
  // auditregel, net als de andere testgegevens. Een besluit van Matthijs (2026-12-08): testgegevens via de database waar
  // de API dat niet kan.

  async cliëntLijktOpEenBekende(melding: string): Promise<void> {
    const [id, herkomst, persoon, kandidaat] = [uniekId(melding), randomUUID(), randomUUID(), randomUUID()];
    // Een achternaam van deze run: zo lijkt niemand anders erop.
    const wie = { voornamen: 'Sam', achternaam: `Synthetisch ${id}`, geboortedatum: '1985-02-14' };
    await alsBeheerder(await gemeenteVanMelding(id))
      .transaction()
      .execute(async (trx) => {
        await trx.insertInto('herkomst').values({ id: herkomst, soort: 'invoer' }).execute();
        await trx
          .insertInto('persoon')
          .values([
            { id: kandidaat, ...wie, postcode: '0000 YY', huisnummer: '12', gegevens_herkomst: herkomst },
            { id: persoon, ...wie, postcode: '0000 ZZ', huisnummer: '7', gegevens_herkomst: herkomst },
          ])
          .execute();
        await trx
          .insertInto('betrokkenheid')
          .values({ melding: id, persoon, rol: 'cliënt', koppelgrond: 'zonder BSN', koppelherkomst: herkomst })
          .execute();
        await trx
          .insertInto('taak')
          .values({
            id: randomUUID(),
            soort: 'mogelijke dubbele persoon',
            melding: id,
            correctieverzoek: null,
            persoon,
            kandidaat,
          })
          .execute();
      });
  }

  async meldingVanInwoner(
    melding: string,
    inwoner: string,
    consulent: string,
    opties: { readonly hulpvraag: boolean; readonly afgerond: boolean },
  ): Promise<void> {
    const gemeente = gemeenteVan(consulent);
    if (gemeenteVan(inwoner) !== gemeente) throw new Error(`${inwoner} woont niet in de gemeente van ${consulent}`);
    const consulentId = await gebruikerId(gemeente, gebruikersnaam(consulent));
    const bsn = bsnVan(inwoner);
    await alsBeheerder(gemeente)
      .transaction()
      .execute(async (trx) => {
        // De inwoner zoals de gemeente hem kent, bij zijn BSN; kent ze hem nog niet, dan zoals na een melding (R-006).
        let persoon = (await trx.selectFrom('persoon').select('id').where('bsn', '=', bsn).executeTakeFirst())?.id;
        const herkomst = randomUUID();
        await trx.insertInto('herkomst').values({ id: herkomst, soort: 'brp' }).execute();
        if (persoon === undefined) {
          persoon = randomUUID();
          await trx
            .insertInto('persoon')
            .values({ id: persoon, bsn, bsn_herkomst: herkomst, ...brpGegevensBij(bsn), gegevens_herkomst: herkomst })
            .execute();
        }
        await trx
          .insertInto('melding')
          .values({
            id: uniekId(melding),
            meldingsdatum: STANDAARD_MELDINGSDATUM_VOOR_EEN_ZAAK,
            toegewezen_aan: consulentId,
            team: STANDAARDTEAM,
            status: opties.afgerond ? 'afgerond' : 'nieuw',
            hulpvraag: opties.hulpvraag ? hulpvraagBij(melding) : null,
          })
          .execute();
        await trx
          .insertInto('betrokkenheid')
          .values({
            melding: uniekId(melding),
            persoon,
            rol: 'cliënt',
            koppelgrond: 'gelijk BSN',
            koppelherkomst: herkomst,
          })
          .execute();
      });
  }

  async verslagVerstrektOp(melding: string, dag: string): Promise<void> {
    const id = uniekId(melding);
    const gemeente = await gemeenteVanMelding(id);
    const verslag = `V-${id}`;
    await alsBeheerder(gemeente)
      .transaction()
      .execute(async (trx) => {
        let cliënt = (
          await trx
            .selectFrom('betrokkenheid')
            .select('persoon')
            .where('melding', '=', id)
            .where('rol', '=', 'cliënt')
            .executeTakeFirst()
        )?.persoon;
        if (cliënt === undefined) {
          // Een melding uit de specificatie heeft nog geen cliënt: een persoon zonder BSN, zoals de andere testgegevens.
          const herkomst = randomUUID();
          cliënt = randomUUID();
          await trx.insertInto('herkomst').values({ id: herkomst, soort: 'invoer' }).execute();
          await trx
            .insertInto('persoon')
            .values({ id: cliënt, bsn: null, bsn_herkomst: null, gegevens_herkomst: herkomst })
            .execute();
          await trx
            .insertInto('betrokkenheid')
            .values({
              melding: id,
              persoon: cliënt,
              rol: 'cliënt',
              koppelgrond: 'zonder BSN',
              koppelherkomst: herkomst,
            })
            .execute();
        }
        await trx.insertInto('verslag').values({ id: verslag, melding: id }).execute();
        await trx
          .insertInto('verslagversie')
          .values({
            verslag,
            versie: 1,
            // 10:00 Nederlandse tijd (in november UTC+1): de dag in Nederland is de dag uit de specificatie (R-013).
            verstrekt_op: `${dag}T09:00:00.000Z`,
            verstrekt_aan: cliënt,
            verstrekt_door: 'testgegevens',
          })
          .execute();
        await trx
          .insertInto('versieonderwerp')
          .values(
            ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((letter) => ({
              verslag,
              versie: 1,
              letter,
              inhoud: `Synthetisch: de uitkomst van het onderzoek voor onderwerp ${letter}.`,
              niet_van_toepassing_reden: null,
              herkomst: 'gesprek',
            })),
          )
          .execute();
      });
  }

  async cliëntVan(melding: string): Promise<CliëntVanDeZaak> {
    const id = apiId(melding);
    const { voornamen, achternaam, geboortedatum } = await alsBeheerder(await gemeenteVanMelding(id))
      .selectFrom('betrokkenheid')
      .innerJoin('persoon', 'persoon.id', 'betrokkenheid.persoon')
      .select(['persoon.voornamen', 'persoon.achternaam'])
      .select(sql<string | null>`to_char(persoon.geboortedatum, 'YYYY-MM-DD')`.as('geboortedatum'))
      .where('betrokkenheid.melding', '=', id)
      .where('betrokkenheid.rol', '=', 'cliënt')
      .executeTakeFirstOrThrow();
    const naam = [voornamen, achternaam].filter((deel) => deel !== null).join(' ');
    return { naam: naam === '' ? null : naam, geboortedatum };
  }

  async kenmerkenVan(melding: string): Promise<readonly string[]> {
    const id = uniekId(melding);
    const rij = await alsBeheerder(await gemeenteVanMelding(id))
      .selectFrom('melding')
      .select('hulpvraag')
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    return rij.hulpvraag === null ? [id] : [id, rij.hulpvraag];
  }

  async werktOokAlsConsulent(medewerker: string): Promise<void> {
    await voegRolToe(gemeenteVan(medewerker), gebruikersnaam(medewerker), 'consulent');
  }

  async teamBestaat(team: string, gemeente: string): Promise<void> {
    legTeamVast(team, gemeente);
    await alsBeheerder(gemeentecode(gemeente))
      .insertInto('team')
      .values({ id: idVanTeam(team), naam: teamnaam(team) })
      .execute();
  }

  async wordtLid(medewerker: string, team: string, rol: Teamrol): Promise<void> {
    const gemeente = gemeenteVanTeam(team);
    if (gemeenteVan(medewerker) !== gemeente) throw new Error(`${medewerker} werkt niet voor de gemeente van ${team}`);
    const lid = { gemeente, team: idVanTeam(team), medewerker: await medewerkerId(medewerker) };
    await alsBeheerder(gemeente)
      .insertInto('teamlid')
      .values({ team: lid.team, medewerker: lid.medewerker, rol })
      .execute();
    tijdelijk.teamleden.push(lid);
    // Een teamlid heeft een naam, zoals in de demo (ADR-0034): de teamleider kiest een consulent op naam in de
    // werkplek (T2). Dezelfde synthetische naam als in de realm ("Fatima Synthetisch"); de browserdriver zoekt alleen
    // op de voornaam uit de specificatie.
    await geefMedewerkerEenNaamAlsTestgegeven(medewerker, `${medewerker} Synthetisch`);
  }

  async verlaatTeam(medewerker: string, team: string): Promise<void> {
    await alsBeheerder(gemeenteVanTeam(team))
      .deleteFrom('teamlid')
      .where('team', '=', idVanTeam(team))
      .where('medewerker', '=', await medewerkerId(medewerker))
      .execute();
  }

  async legMeldingBijTeam(
    melding: string,
    meldingsdatum: string,
    team: string,
    consulent: string | null,
    afgerond = false,
  ): Promise<void> {
    await database(gemeenteVanTeam(team))
      .insertInto('melding')
      .values({
        id: uniekId(melding),
        meldingsdatum,
        toegewezen_aan: consulent === null ? null : await medewerkerId(consulent),
        team: idVanTeam(team),
        // Een afgeronde melding gaat bij overdragen niet over (C-R06, GC-047).
        ...(afgerond ? { status: 'afgerond' as const } : {}),
      })
      .execute();
  }

  async legKlareZakenBijTeam(team: string, bekendOp: string, onderzoeksdagen: readonly number[]): Promise<void> {
    const wie = uniekId(`klaar-${randomUUID()}`);
    const op = `${bekendOp}T09:00:00Z`;
    await database(gemeenteVanTeam(team))
      .transaction()
      .execute(async (trx) => {
        await sql`insert into herkomst (id, soort) values (${wie}, 'invoer')`.execute(trx);
        await sql`insert into persoon (id, achternaam, gegevens_herkomst) values (${wie}, 'Synthetisch', ${wie})`.execute(
          trx,
        );
        for (const [i, dagen] of onderzoeksdagen.entries()) {
          const id = `${wie}-${i}`;
          const ontvangen = sql`${bekendOp}::date - ${dagen}::int`;
          await sql`insert into melding (id, meldingsdatum, status, team)
            values (${id}, ${ontvangen}, 'afgerond', ${idVanTeam(team)})`.execute(trx);
          await sql`insert into toewijzing (melding, consulent, tijdstip, soort, actor)
            values (${id}, ${wie}, ${op}::timestamptz - ${dagen}::int * interval '1 day', 'herverdelen', ${wie})`.execute(
            trx,
          );
          await sql`insert into verslag (id, melding) values (${id}, ${id})`.execute(trx);
          await sql`insert into verslagversie (verslag, versie, verstrekt_op, verstrekt_door, verstrekt_aan)
            values (${id}, 1, ${op}, ${wie}, ${wie})`.execute(trx);
          await sql`insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
            values (${id}, ${id}, 'hulp-bij-het-huishouden', ${bekendOp}, 'portaal', ${op})`.execute(trx);
          await sql`insert into conceptbeschikking (aanvraag, volgnummer, motivering, ingangsdatum, einddatum, omvang_volume, omvang_eenheid,
              omvang_frequentie, opgeslagen_door, opgeslagen_op)
            values (${id}, 1, 'Synthetisch', ${bekendOp}, ${bekendOp}, 3, 'uur', 'per week', ${wie}, ${op})`.execute(
            trx,
          );
          await sql`insert into aanbieding (aanvraag, volgnummer, verslagversie, aangeboden_door, aangeboden_op)
            values (${id}, 1, 1, ${wie}, ${op})`.execute(trx);
          await sql`insert into beschikking (aanvraag, volgnummer, inhoud, sjabloonversie, toets, kanaal, dagtekening, vastgesteld_op,
              bekendgemaakt_op, vastgesteld_door)
            values (${id}, 1, '{"synthetisch": true}', 'test', 'nooit', 'portaal', ${bekendOp}, ${op}, ${op}, ${`${wie}-b`})`.execute(
            trx,
          );
        }
      });
  }

  async statusVan(gemeente: string, melding: string): Promise<string> {
    const rij = await database(gemeentecode(gemeente))
      .selectFrom('melding')
      .select('status')
      .where('id', '=', uniekId(melding))
      .executeTakeFirst();
    if (!rij) throw new Error(`${melding} bestaat niet in ${gemeente}`);
    return rij.status;
  }

  async ruimOp(): Promise<void> {
    try {
      await ruimHetPortaalteamOp();
      await ruimDeTeamledenOp();
      await ruimDeTeamsVanHetScenarioOp();
      await trekDeGeplandeOndertekeningenIn();
      await trekDeGeplandeVerdeelregelsIn();
      await zetDeSignaalgrensTerug();
      await handelDeVoorstellenAf();
      await zetDeControlesTerug();
      await herstelHetAanbod();
      await herstelDeAanbieders();
    } finally {
      await herstelRollen();
    }
  }

  // Beheer van teams en medewerkers (R-023, ADR-0035). Als beheerrol: de app-rol leest de geschiedenis niet (BE-T2).

  async isBekendAlsMedewerker(medewerker: string): Promise<void> {
    await geefMedewerkerEenNaamAlsTestgegeven(medewerker, `${medewerker} Synthetisch`);
  }

  async kiestAndereAanbieder(bij: string, naam: string): Promise<void> {
    const gemeente = gemeentecode(bij);
    const db = alsBeheerder(gemeente);
    const { voorziening, was } = await db
      .selectFrom('voorziening_product as p')
      .innerJoin('voorziening as v', 'v.id', 'p.voorziening')
      .select(['p.voorziening', 'p.aanbieder as was'])
      .where('v.naam', '=', naam)
      .where('p.geldt_van', 'is', null)
      .orderBy('p.id', 'desc')
      .executeTakeFirstOrThrow();
    tijdelijk.aanbieders.push({ gemeente, voorziening, was });
    await db
      .insertInto('aanbieder')
      .values(ANDERE_AANBIEDER)
      .onConflict((oc) => oc.doNothing())
      .execute();
    await geefVoorzieningAan(db, voorziening, ANDERE_AANBIEDER.id);
  }

  gemeenteVanTeam(team: string): string {
    return gemeenteVanTeam(team);
  }

  async isLid(medewerker: string, team: string, rol: Teamrol): Promise<boolean> {
    const rij = await alsBeheerder(gemeenteVanTeam(team))
      .selectFrom('teamlid')
      .select('rol')
      .where('team', '=', idVanTeam(team))
      .where('medewerker', '=', await medewerkerId(medewerker))
      .where('rol', '=', rol)
      .executeTakeFirst();
    return rij !== undefined;
  }

  async teamIn(gemeente: string | null, team: string): Promise<{ naam: string; leden: number } | null> {
    const db = alsBeheerder(gemeente === null ? gemeenteVanTeam(team) : gemeentecode(gemeente));
    const rij = await db.selectFrom('team').select('naam').where('id', '=', idVanTeam(team)).executeTakeFirst();
    if (!rij) return null;
    const leden = await db.selectFrom('teamlid').select('medewerker').where('team', '=', idVanTeam(team)).execute();
    return { naam: teamUitNaam(rij.naam), leden: leden.length };
  }

  async geschiedenisVanTeam(team: string): Promise<readonly Geschiedenisregel[]> {
    const db = alsBeheerder(gemeenteVanTeam(team));
    const id = idVanTeam(team);
    const teamrijen = await db
      .selectFrom('team_geschiedenis')
      .selectAll()
      .where('team', '=', id)
      .orderBy('id')
      .execute();
    const lidrijen = await db
      .selectFrom('teamlid_geschiedenis')
      .selectAll()
      .where('team', '=', id)
      .orderBy('id')
      .execute();
    const regels: Geschiedenisregel[] = [];
    for (const r of teamrijen) {
      regels.push({
        wat: 'team',
        soort: r.soort,
        door: await naamBijId(r.actor, r.actortype),
        wie: null,
        rol: null,
        naam: r.naam === null ? null : teamUitNaam(r.naam),
      });
    }
    for (const r of lidrijen) {
      regels.push({
        wat: 'lidmaatschap',
        soort: r.soort,
        door: await naamBijId(r.actor, r.actortype),
        wie: await naamBijId(r.medewerker, null),
        rol: r.rol,
        naam: null,
      });
    }
    return regels;
  }

  async geschiedenisVanMedewerker(medewerker: string): Promise<readonly Geschiedenisregel[]> {
    const rijen = await alsBeheerder(await gemeenteVanMedewerkerId(medewerker))
      .selectFrom('medewerker_geschiedenis')
      .selectAll()
      .where('medewerker', '=', medewerker)
      .orderBy('id')
      .execute();
    const regels: Geschiedenisregel[] = [];
    for (const r of rijen) {
      regels.push({
        wat: 'medewerker',
        soort: r.soort,
        door: await naamBijId(r.actor, r.actortype),
        wie: null,
        rol: null,
        naam: r.weergavenaam,
      });
    }
    return regels;
  }

  async naamVanMedewerker(medewerker: string): Promise<string | null> {
    const rij = await alsBeheerder(await gemeenteVanMedewerkerId(medewerker))
      .selectFrom('medewerker')
      .select('weergavenaam')
      .where('id', '=', medewerker)
      .executeTakeFirst();
    return rij?.weergavenaam ?? null;
  }

  async auditOverBeheer(
    gemeente: string,
    medewerker: string,
    over: { readonly team: string } | { readonly lid: string } | { readonly medewerker: string },
  ): Promise<readonly { handeling: string; doel: string; tijdstip: Date }[]> {
    const [objecttype, objectId] =
      'team' in over
        ? ['team', idVanTeam(over.team)]
        : 'lid' in over
          ? ['teamlid', idVanTeam(over.lid)]
          : ['medewerker', over.medewerker];
    return database(gemeentecode(gemeente))
      .selectFrom('audit')
      .select(['handeling', 'doel', 'tijdstip'])
      .where('actor', '=', await medewerkerId(medewerker))
      .where('objecttype', '=', objecttype)
      .where('object_id', '=', objectId)
      .orderBy('id')
      .execute();
  }

  auditOverMelding(gemeente: string, melding: string): Promise<readonly AuditregelOverMelding[]> {
    return auditOver(gemeente, melding, melding);
  }

  auditOverDeMelding(gemeente: string, melding: string): Promise<readonly AuditregelOverMelding[]> {
    return auditOver(gemeente, apiId(melding), apiId(melding));
  }

  auditOverDocument(gemeente: string, melding: string, document: string): Promise<readonly AuditregelOverMelding[]> {
    return auditOver(gemeente, melding, document);
  }

  async auditOverHetVerslag(gemeente: string, melding: string): Promise<readonly AuditregelOverMelding[]> {
    const verslag = await database(gemeentecode(gemeente))
      .selectFrom('verslag')
      .select('id')
      .where('melding', '=', melding)
      .executeTakeFirst();
    if (!verslag) throw new Error(`Er is geen verslag bij ${melding} in ${gemeente}`);
    return auditOver(gemeente, melding, verslag.id);
  }

  async isToegewezen(gemeente: string, melding: string): Promise<boolean> {
    const rij = await database(gemeentecode(gemeente))
      .selectFrom('melding')
      .select('toegewezen_aan')
      .where('id', '=', melding)
      .executeTakeFirst();
    if (!rij) throw new Error(`${melding} bestaat niet in ${gemeente}`);
    return rij.toegewezen_aan !== null;
  }

  async isToegewezenAan(melding: string, consulent: string): Promise<boolean> {
    const rij = await database(gemeenteVan(consulent))
      .selectFrom('melding')
      .select('toegewezen_aan')
      .where('id', '=', apiId(melding))
      .executeTakeFirst();
    if (!rij) throw new Error(`${melding} bestaat niet in de gemeente van ${consulent}`);
    return rij.toegewezen_aan === (await medewerkerId(consulent));
  }

  async ligtZonderConsulentBij(melding: string, team: string): Promise<boolean> {
    const rij = await database(gemeenteVanTeam(team))
      .selectFrom('melding')
      .select(['team', 'toegewezen_aan'])
      .where('id', '=', apiId(melding))
      .executeTakeFirst();
    if (!rij) throw new Error(`${melding} bestaat niet in de gemeente van ${team}`);
    return rij.team === idVanTeam(team) && rij.toegewezen_aan === null;
  }

  async heeftNooitIngestemd(inwoner: string): Promise<void> {
    await sql`delete from instemming_portaal
      where persoon in (select id from persoon where bsn = ${bsnVan(inwoner)})`.execute(
      alsBeheerder(gemeenteVan(inwoner)),
    );
  }

  async wijsGemeldeMeldingToe(melding: string, consulent: string): Promise<void> {
    // Als beheerrol, zoals de andere testgegevens voor teams; zonder auditregel en zonder toewijzingsgeschiedenis.
    const gewijzigd = await alsBeheerder(gemeenteVan(consulent))
      .updateTable('melding')
      .set({ toegewezen_aan: await medewerkerId(consulent) })
      .where('id', '=', melding)
      .executeTakeFirst();
    if (gewijzigd.numUpdatedRows !== 1n) throw new Error(`${melding} bestaat niet in de gemeente van ${consulent}`);
  }

  async verdeelPortaalmeldingen(gemeente: string, soort: Verdeling): Promise<void> {
    const code = gemeentecode(gemeente);
    const db = alsBeheerder(code);
    const was = await geldendeRegel(db, STANDAARDTEAM);
    const regel = { id: uniekId(`VR-${soort}`), soort };
    await legRegelVast(db, STANDAARDTEAM, regel);
    if (!tijdelijk.regels.some((r) => r.gemeente === code)) tijdelijk.regels.push({ gemeente: code, was });
  }

  async zijnGenoegConsulenten(gemeente: string): Promise<void> {
    const db = alsBeheerder(gemeentecode(gemeente));
    const medewerkers = Array.from({ length: GENOEG_MEDEWERKERS }, (_, i) => uniekId(`GEBRUIK-${i}`));
    tijdelijk.gebruik.push(async () => {
      await db.deleteFrom('teamlid').where('medewerker', 'in', medewerkers).execute();
      await db.deleteFrom('ooit_ingelogd').where('medewerker', 'in', medewerkers).execute();
    });
    await db
      .insertInto('team')
      .values({ id: GEBRUIKTEAM, naam: 'Team Gebruik (synthetisch)' })
      .onConflict((oc) => oc.column('id').doNothing())
      .execute();
    await db
      .insertInto('ooit_ingelogd')
      .values(medewerkers.map((medewerker) => ({ medewerker })))
      .execute();
    await db
      .insertInto('teamlid')
      .values(medewerkers.map((medewerker) => ({ team: GEBRUIKTEAM, medewerker, rol: 'consulent' })))
      .execute();
  }

  async zetGebruik(gemeente: string, contactmomenten: number | null): Promise<void> {
    const db = alsBeheerder(gemeentecode(gemeente));
    const zet = async (tellen: boolean, tellers: Gebruiksteller[]) => {
      await db.updateTable('gemeente_instelling').set({ gebruik_tellen: tellen }).execute();
      await db.deleteFrom('gebruiksteller').execute();
      if (tellers.length > 0) await db.insertInto('gebruiksteller').values(tellers).execute();
    };
    const was = await db.selectFrom('gemeente_instelling').select('gebruik_tellen').executeTakeFirstOrThrow();
    const tellers = await db.selectFrom('gebruiksteller').selectAll().execute();
    tijdelijk.gebruik.push(() => zet(was.gebruik_tellen, tellers));
    // Een maandag, zoals de tabel eist.
    const teller = { week: '2026-12-07', onderwerp: 'contactmoment' };
    await zet(
      contactmomenten !== null,
      contactmomenten === null
        ? []
        : [
            { ...teller, soort: 'begonnen', bij: '', aantal: contactmomenten },
            { ...teller, soort: 'gestopt', bij: 'kanaal', aantal: contactmomenten },
          ],
    );
  }

  async legWijkBijTeam(inwoner: string, team: string | null): Promise<void> {
    const db = alsBeheerder(gemeenteVan(inwoner));
    const { postcode, huisnummer } = brpGegevensBij(bsnVan(inwoner));
    tijdelijk.wijken.push(
      await zetAdresInWijk(db, { postcode, huisnummer: Number.parseInt(huisnummer, 10), wijkcode: SCENARIOWIJK }),
    );
    await koppelWijk(db, SCENARIOWIJK, team === null ? null : idVanTeam(team));
    tijdelijk.wijken.push(async () => void (await koppelWijk(db, SCENARIOWIJK, null)));
  }

  async wordtLidVanHetPortaalteam(medewerker: string, rol: Teamrol): Promise<void> {
    await lidVanHetPortaalteam(gemeenteVan(medewerker), await medewerkerId(medewerker), rol);
  }

  async heeftDeMinsteInHetPortaalteam(consulent: string): Promise<void> {
    const gemeente = gemeenteVan(consulent);
    const id = await medewerkerId(consulent);
    const collega = uniekId('C-COLLEGA');
    // Alleen deze twee consulenten in het team; een ander lid zou de uitkomst onbepaald maken.
    const anderen = await alsBeheerder(gemeente)
      .selectFrom('teamlid')
      .select('medewerker')
      .where('team', '=', STANDAARDTEAM)
      .where('rol', '=', 'consulent')
      .where('medewerker', '<>', id)
      .execute();
    if (anderen.length > 0) throw new Error(`Het portaalteam in ${gemeente} heeft al een andere consulent`);
    await lidVanHetPortaalteam(gemeente, id, 'consulent');
    await lidVanHetPortaalteam(gemeente, collega, 'consulent');
    // De collega krijgt één open melding meer dan de consulent nu heeft, wat eerdere runs ook achterlieten.
    const hulp = Array.from({ length: (await openInHetPortaalteam(gemeente, id)) + 1 }, (_, i) => uniekId(`HULP-${i}`));
    await alsBeheerder(gemeente)
      .insertInto('melding')
      .values(hulp.map((m) => ({ id: m, meldingsdatum: '2026-11-02', team: STANDAARDTEAM, toegewezen_aan: collega })))
      .execute();
    tijdelijk.hulpmeldingen.push(...hulp.map((m) => ({ gemeente, id: m })));
  }

  // Toewijzen en verdelen (R-009, C-R02; toewijzen-en-verdelen.feature): de stand in het portaalteam, als beheerrol.

  async openstaandInHetPortaalteam(eerste: string, tweede: string, stand: 'evenveel' | 'minder'): Promise<void> {
    const gemeente = gemeenteVan(eerste);
    if (gemeenteVan(tweede) !== gemeente) throw new Error(`${eerste} en ${tweede} werken niet voor dezelfde gemeente`);
    const [a, b] = [await medewerkerId(eerste), await medewerkerId(tweede)];
    const anderen = (await consulentenInHetPortaalteam(gemeente)).filter((c) => c !== a && c !== b);
    if (anderen.length > 0) throw new Error(`Het portaalteam in ${gemeente} heeft nog een andere consulent`);
    const [openA, openB] = [await openInHetPortaalteam(gemeente, a), await openInHetPortaalteam(gemeente, b)];
    // Hulpmeldingen bij wie er te weinig heeft; wat eerdere runs achterlieten, telt mee (LES-0011).
    const doelB = stand === 'evenveel' ? Math.max(openA, openB) : Math.max(openA + 1, openB);
    const doelA = stand === 'evenveel' ? doelB : doelB - 1;
    const hulp = [
      ...Array.from({ length: doelA - openA }, (_, i) => ({ id: uniekId(`HULP-A-${i}`), aan: a })),
      ...Array.from({ length: doelB - openB }, (_, i) => ({ id: uniekId(`HULP-B-${i}`), aan: b })),
    ];
    if (hulp.length === 0) return;
    await alsBeheerder(gemeente)
      .insertInto('melding')
      .values(hulp.map((h) => ({ id: h.id, meldingsdatum: '2026-11-02', team: STANDAARDTEAM, toegewezen_aan: h.aan })))
      .execute();
    tijdelijk.hulpmeldingen.push(...hulp.map((h) => ({ gemeente, id: h.id })));
  }

  async laatsteToewijzingLaterDan(eerste: string, tweede: string): Promise<void> {
    const gemeente = gemeenteVan(eerste);
    const [a, b] = [await medewerkerId(eerste), await medewerkerId(tweede)];
    const db = alsBeheerder(gemeente);
    // Een afgeronde melding: ze telt niet mee bij de openstaande meldingen. De toewijzing kan niet weg (de
    // geschiedenis groeit alleen, ADR-0027), dus de melding ook niet; ze heet naar dit scenario.
    const melding = uniekId('LAATSTE-TOEWIJZING');
    await db
      .insertInto('melding')
      .values({ id: melding, meldingsdatum: '2026-11-02', team: STANDAARDTEAM, toegewezen_aan: a, status: 'afgerond' })
      .execute();
    await db
      .insertInto('toewijzing')
      .values({
        melding,
        consulent: a,
        tijdstip: new Date().toISOString(),
        soort: 'herverdelen',
        reden: 'anders',
        toelichting: 'Synthetisch testgegeven: de laatste toewijzing.',
        actor: 'testgegevens',
      })
      .execute();
    const laatste = async (consulent: string) =>
      (
        await db
          .selectFrom('toewijzing')
          .select((eb) => eb.fn.max('tijdstip').as('laatste'))
          .where('consulent', '=', consulent)
          .executeTakeFirst()
      )?.laatste;
    const [tijdA, tijdB] = [await laatste(a), await laatste(b)];
    if (tijdA === undefined || (tijdB !== undefined && tijdB !== null && new Date(tijdB) >= new Date(tijdA)))
      throw new Error(`De laatste toewijzing van ${eerste} is niet later dan die van ${tweede}`);
  }

  async isVandaagAfwezig(medewerker: string): Promise<void> {
    await afwezigVandaag(gemeenteVan(medewerker), await medewerkerId(medewerker));
  }

  async ruimAfwezigheidOp(medewerker: string): Promise<void> {
    const [gemeente, id] = [gemeenteVan(medewerker), await medewerkerId(medewerker)];
    if (tijdelijk.afwezigen.some((a) => a.gemeente === gemeente && a.medewerker === id)) return;
    const eerdere = await alsBeheerder(gemeente)
      .selectFrom('afwezigheid')
      .select('id')
      .where('medewerker', '=', id)
      .execute();
    tijdelijk.afwezigen.push({ gemeente, medewerker: id, behalve: eerdere.map((r) => r.id) });
  }

  async logdeNooitIn(medewerker: string): Promise<void> {
    const [gemeente, id] = [gemeenteVan(medewerker), await medewerkerId(medewerker)];
    const weg = await alsBeheerder(gemeente)
      .deleteFrom('ooit_ingelogd')
      .where('medewerker', '=', id)
      .executeTakeFirst();
    if (weg.numDeletedRows === 1n) tijdelijk.nooitIngelogd.push({ gemeente, medewerker: id });
  }

  async alleConsulentenVanHetPortaalteamAfwezig(): Promise<void> {
    const code = tijdelijk.regels.at(-1)?.gemeente;
    if (code === undefined) throw new Error('Het scenario zette geen verdeelregel voor het portaalteam');
    const consulenten = await consulentenInHetPortaalteam(code);
    if (consulenten.length === 0) throw new Error(`Het portaalteam in ${code} heeft geen consulent`);
    for (const consulent of consulenten) await afwezigVandaag(code, consulent);
  }

  // Het contactmoment (R-019), als app-rol: wat er in de database van de gemeente staat, buiten de gebruiker om.

  async hangtContactmomentAan(gemeente: string, contactmoment: string, inwoner: string | null): Promise<boolean> {
    const db = database(gemeentecode(gemeente));
    const rij = await db
      .selectFrom('contactmoment')
      .select('persoon')
      .where('id', '=', contactmoment)
      .executeTakeFirst();
    if (!rij) throw new Error(`Het contactmoment bestaat niet in ${gemeente}`);
    if (inwoner === null || rij.persoon === null) return inwoner === null && rij.persoon === null;
    const persoon = await db.selectFrom('persoon').select('bsn').where('id', '=', rij.persoon).executeTakeFirst();
    return persoon?.bsn === bsnVan(inwoner);
  }

  async meldingenBijContactmoment(gemeente: string, contactmoment: string): Promise<readonly string[]> {
    const rijen = await database(gemeentecode(gemeente))
      .selectFrom('contactmomentmelding')
      .select('melding')
      .where('contactmoment', '=', contactmoment)
      .execute();
    return rijen.map((r) => r.melding);
  }

  async isCliëntVan(gemeente: string, melding: string, inwoner: string): Promise<boolean> {
    const cliënten = await database(gemeentecode(gemeente))
      .selectFrom('betrokkenheid')
      .innerJoin('persoon', 'persoon.id', 'betrokkenheid.persoon')
      .select('persoon.bsn')
      .where('betrokkenheid.melding', '=', melding)
      .where('betrokkenheid.rol', '=', 'cliënt')
      .execute();
    return cliënten.length === 1 && cliënten[0]?.bsn === bsnVan(inwoner);
  }

  async meldingsdatumVan(gemeente: string, melding: string): Promise<string> {
    // Als tekst: pg maakt van een date anders een Date in de tijdzone van de machine.
    const rij = await database(gemeentecode(gemeente))
      .selectFrom('melding')
      .select(sql<string>`to_char(meldingsdatum, 'YYYY-MM-DD')`.as('dag'))
      .where('id', '=', melding)
      .executeTakeFirst();
    if (!rij) throw new Error(`${melding} bestaat niet in ${gemeente}`);
    return rij.dag;
  }

  async kentDeOnbekende(gemeente: string): Promise<boolean> {
    const personen = await database(gemeentecode(gemeente))
      .selectFrom('persoon')
      .select('id')
      .where('bsn', '=', ONBEKEND_BSN)
      .execute();
    return personen.length > 0;
  }

  // Als beheerrol: de app-rol ziet de auditregels van Inkomen niet (row level security, ADR-0050, migratie 0086).
  async merkAudittrail(gemeente: string): Promise<string> {
    const rij = await alsBeheerder(gemeentecode(gemeente))
      .selectFrom('audit')
      .select((eb) => eb.fn.max('id').as('hoogste'))
      .executeTakeFirst();
    return rij?.hoogste ?? '0';
  }

  async auditregelsSinds(
    gemeente: string,
    merkteken: string,
    medewerker: string,
  ): Promise<readonly NieuweAuditregel[]> {
    const rijen = await alsBeheerder(gemeentecode(gemeente))
      .selectFrom('audit')
      .select(['actor', 'actortype', 'handeling', 'objecttype', 'object_id', 'doel', 'tijdstip'])
      .where('actor', '=', await medewerkerId(medewerker))
      .where('id', '>', merkteken)
      .orderBy('id')
      .execute();
    return rijen.map((r) => ({
      handeling: r.handeling,
      doel: r.doel,
      tijdstip: r.tijdstip,
      noemtHetOnbekendeBsn: [r.actor, r.actortype, r.handeling, r.objecttype, r.object_id, r.doel].some((veld) =>
        veld.includes(ONBEKEND_BSN),
      ),
    }));
  }

  async raadplegingenAuditSinds(
    gemeente: string,
    merkteken: string,
    inwoner: string,
    domein: 'wmo' | 'inkomen' | 'jeugd',
  ): Promise<readonly { handeling: string; doel: string }[]> {
    // De regel van Inkomen alleen als beheerrol: de app-rol ziet hem niet (row level security, ADR-0050).
    const code = gemeentecode(gemeente);
    const db = domein === 'inkomen' ? alsBeheerder(code) : database(code);
    const personen = (await db.selectFrom('persoon').select('id').where('bsn', '=', bsnVan(inwoner)).execute()).map(
      (p) => p.id,
    );
    if (personen.length === 0) return [];
    return db
      .selectFrom('audit')
      .select(['handeling', 'doel'])
      .where('actor', 'in', personen)
      .where('objecttype', '=', EIGEN_RAADPLEGINGEN[domein])
      .where('id', '>', merkteken)
      .orderBy('id')
      .execute();
  }

  // Berichten en de kennisgeving (R-021, ADR-0031): de audit en de mail in Mailpit, buiten de gebruiker om.

  async hulpvraagBij(gemeente: string, melding: string): Promise<string | null> {
    const rij = await database(gemeentecode(gemeente))
      .selectFrom('melding')
      .select('hulpvraag')
      .where('id', '=', melding)
      .executeTakeFirstOrThrow();
    return rij.hulpvraag;
  }

  async ontvangstbevestigingBij(gemeente: string, melding: string): Promise<string> {
    const rij = await database(gemeentecode(gemeente))
      .selectFrom('bericht')
      .select('id')
      .where('melding', '=', melding)
      .where('soort', '=', 'ontvangstbevestiging')
      .executeTakeFirst();
    if (!rij) throw new Error(`Geen ontvangstbevestiging bij ${melding} in ${gemeente}`);
    return rij.id;
  }

  // Aanvragen en beschikken (R-016, R-021, R-030; aanvragen-en-beschikken.feature).

  async laatOnderzoekstermijnVerstrijken(melding: string): Promise<void> {
    // Zeven weken terug: de termijn van zes weken is dan voorbij, ook na een verschuiving (R-001). Als beheerrol, zoals
    // de andere testgegevens; de app-rol mag de meldingsdatum en het ontvangsttijdstip niet wijzigen.
    const gemeente = await gemeenteVanMelding(melding);
    const gewijzigd = await sql`
      update melding
      set meldingsdatum = meldingsdatum - 49, ontvangen_op = ontvangen_op - interval '49 days'
      where id = ${melding}`.execute(alsBeheerder(gemeente));
    if (gewijzigd.numAffectedRows !== 1n) throw new Error(`${melding} bestaat niet in ${gemeente}`);
  }

  async laatAanvultermijnVerstrijken(melding: string): Promise<void> {
    const gemeente = await gemeenteVanMelding(melding);
    await laatAanvulvraagVerstrijken(
      gemeente,
      'aanvulverzoek',
      sql`aanvraag in (select id from aanvraag where melding = ${melding})`,
    );
  }

  async berichtBij(gemeente: string, melding: string, soort: string): Promise<string | null> {
    const rij = await database(gemeentecode(gemeente))
      .selectFrom('bericht')
      .select('id')
      .where('melding', '=', melding)
      .where('soort', '=', soort)
      .executeTakeFirst();
    return rij?.id ?? null;
  }

  async toetsBijDeBeschikking(gemeente: string, aanvraag: string): Promise<string | null> {
    // Met SQL, zodat het schema van deze driver niet verandert.
    const { rows } = await sql<{ toets: string }>`select toets from beschikking where aanvraag = ${aanvraag}`.execute(
      database(gemeentecode(gemeente)),
    );
    return rows[0]?.toets ?? null;
  }

  async verslagversieInDeBeschikking(gemeente: string, aanvraag: string): Promise<number | null> {
    // Uit de momentopname van de tekst (ADR-0037), met SQL zoals hierboven. Zonder beschikking een fout, geen null.
    const { rows } = await sql<{ versie: number | null }>`
      select (inhoud->'verslag'->>'versie')::int as versie from beschikking where aanvraag = ${aanvraag}`.execute(
      database(gemeentecode(gemeente)),
    );
    if (rows.length !== 1) throw new Error(`Verwacht één beschikking, gevonden: ${rows.length}`);
    return rows[0]?.versie ?? null;
  }

  // De toewijzing naar de aanbieder (ADR-0038). Als beheerrol en met SQL: de app-rol leest de XML niet (optie 3A), en
  // zo verandert het schema van deze driver niet.

  async stuurDeNagebootsteKeten(gemeente: string, aanvraag: string, gedrag: Ketengedrag): Promise<void> {
    await sql`
      insert into nagebootste_keten_aanwijzing (aanvraag, gedrag) values (${aanvraag}, ${gedrag})
      on conflict (aanvraag) do update set gedrag = excluded.gedrag`.execute(alsBeheerder(gemeentecode(gemeente)));
  }

  async toewijzingBij(gemeente: string, aanvraag: string): Promise<ToewijzingInDeWachtrij | null> {
    const db = alsBeheerder(gemeentecode(gemeente));
    const { rows: toewijzingen } = await sql<{ id: string; toewijzingsnummer: number; aanbieder: string }>`
      select t.id, t.toewijzingsnummer, a.naam as aanbieder
      from toewijzing_aanbieder t join aanbieder a on a.id = t.aanbieder
      where t.aanvraag = ${aanvraag}`.execute(db);
    const toewijzing = toewijzingen[0];
    if (!toewijzing) return null;
    const { rows } = await sql<{
      soort: string;
      identificatie: string;
      aanleiding: BerichtVoorDeAanbieder['aanleiding'];
      inhoud: string;
      pogingen: BerichtVoorDeAanbieder['pogingen'] | null;
      retour: BerichtVoorDeAanbieder['retour'];
    }>`
      select b.soort, b.identificatie, b.aanleiding, b.inhoud,
        (select array_agg(p.uitkomst order by p.volgnummer) from verzendpoging p where p.bericht = b.id) as pogingen,
        (select r.uitkomst from retourbericht r where r.bericht = b.id) as retour
      from uitgaand_bericht b where b.toewijzing = ${toewijzing.id}
      order by b.gemaakt_op, b.identificatie`.execute(db);
    return {
      toewijzingsnummer: Number(toewijzing.toewijzingsnummer),
      aanbieder: toewijzing.aanbieder,
      berichten: rows.map((r) => ({
        soort: r.soort,
        kenmerk: r.identificatie,
        aanleiding: r.aanleiding,
        inhoud: r.inhoud,
        pogingen: r.pogingen ?? [],
        retour: r.retour,
      })),
    };
  }

  async wachtOpDeVerzender(gemeente: string, aanvraag: string, tot: Verzendmoment, wachtMs: number): Promise<boolean> {
    const einde = Date.now() + wachtMs;
    for (;;) {
      const laatste = (await this.toewijzingBij(gemeente, aanvraag))?.berichten.at(-1);
      const zover =
        laatste !== undefined &&
        (tot === 'een transportfout'
          ? laatste.pogingen.includes('transportfout')
          : tot === 'verzonden'
            ? laatste.pogingen.includes('aangenomen')
            : tot === 'retour verwerkt'
              ? laatste.retour !== null
              : await this.#heeftRetourtaak(gemeente, aanvraag));
      if (zover || Date.now() >= einde) return zover;
      await new Promise((klaar) => setTimeout(klaar, 250));
    }
  }

  /** Of er een taak `retourbericht` is bij het laatste bericht van de toewijzing. */
  async #heeftRetourtaak(gemeente: string, aanvraag: string): Promise<boolean> {
    const { rows } = await sql<{ aantal: string }>`
      select count(*) as aantal from taak k
      where k.soort = 'retourbericht' and k.uitgaand_bericht = (
        select b.id from uitgaand_bericht b join toewijzing_aanbieder t on t.id = b.toewijzing
        where t.aanvraag = ${aanvraag} order by b.gemaakt_op desc, b.identificatie desc limit 1)`.execute(
      alsBeheerder(gemeentecode(gemeente)),
    );
    return Number(rows[0]?.aantal ?? 0) > 0;
  }

  async zetDeVerzendingTerug(gemeente: string, aanvraag: string, dagen: number): Promise<void> {
    // Alleen de poging die is aangenomen: de retourtermijn loopt vanaf de dag van verzenden (R-032).
    const gewijzigd = await sql`
      update verzendpoging p set tijdstip = p.tijdstip - make_interval(days => ${dagen})
      where p.uitkomst = 'aangenomen' and p.bericht in (
        select b.id from uitgaand_bericht b join toewijzing_aanbieder t on t.id = b.toewijzing
        where t.aanvraag = ${aanvraag})`.execute(alsBeheerder(gemeentecode(gemeente)));
    if (gewijzigd.numAffectedRows !== 1n) throw new Error(`Geen verzonden bericht bij aanvraag ${aanvraag}`);
  }

  async auditOverDeToewijzing(gemeente: string, aanvraag: string): Promise<readonly AuditregelOverDeToewijzing[]> {
    const { rows } = await sql<{ handeling: string; doel: string; actor: string; actortype: string }>`
      select a.handeling, a.doel, a.actor, a.actortype from audit a
      where (a.objecttype = 'toewijzing' and a.object_id in (
          select t.id from toewijzing_aanbieder t where t.aanvraag = ${aanvraag}))
        or (a.objecttype = 'uitgaand bericht' and a.object_id in (
          select b.id from uitgaand_bericht b join toewijzing_aanbieder t on t.id = b.toewijzing
          where t.aanvraag = ${aanvraag}))
      order by a.id`.execute(alsBeheerder(gemeentecode(gemeente)));
    // De medewerkers uit de specificatie die voor deze gemeente werken, op hun ID.
    const namen = new Map<string, string>();
    for (const naam of bekendeGebruikers()) {
      if (gemeenteVan(naam) !== gemeentecode(gemeente)) continue;
      try {
        namen.set(await medewerkerId(naam), naam);
      } catch {
        // Een inwoner uit de achtergrond is geen medewerker in de realm; die deed dit niet.
      }
    }
    return rows.map((r) => ({
      handeling: r.handeling,
      doel: r.doel,
      door: r.actortype === 'systeem' ? 'het systeem' : (namen.get(r.actor) ?? 'een ander'),
    }));
  }

  async retourtaakBij(
    gemeente: string,
    melding: string,
  ): Promise<{ id: string; status: 'open' | 'afgehandeld' } | null> {
    const { rows } = await sql<{ id: string; afgehandeld: boolean }>`
      select k.id, exists (select 1 from taakafhandeling h where h.taak = k.id) as afgehandeld
      from taak k where k.melding = ${melding} and k.soort = 'retourbericht'
      order by k.aangemaakt desc limit 1`.execute(alsBeheerder(gemeentecode(gemeente)));
    const taak = rows[0];
    return taak ? { id: taak.id, status: taak.afgehandeld ? 'afgehandeld' : 'open' } : null;
  }

  // Bewaren en vernietigen (R-034 tot en met R-036; ADR-0040, ADR-0041). Vijftien jaar wachten kan een test niet: de
  // zaak uit het verleden zet de beheerrol neer, met auditregels van toen, zoals vernietigen.integratie.test.ts en
  // scripts/cluster/oefen-herstel.sh. De cliënt is een synthetische persoon zonder BSN: zo komt de oude zaak niet in
  // "mijn zaken" van een testinwoner, die elk later scenario deelt (LES-0011).

  async afgerondeZaakUitHetVerleden(
    zaak: string,
    consulent: string,
    team: string,
    jarenGeleden: number,
    zelfdePersoonAls: string | null,
  ): Promise<ZaakUitHetVerleden> {
    const gemeente = gemeenteVanTeam(team);
    if (gemeenteVan(consulent) !== gemeente) throw new Error(`${consulent} werkt niet voor de gemeente van ${team}`);
    const id = uniekId(zaak);
    const aanvraag = aanvraagBijZaak(id);
    const herkomst = `H-${id}`;
    const laatsteWijziging = dagJarenGeleden(jarenGeleden);
    const bekendgemaakt = `${laatsteWijziging}T10:00:00Z`;
    const consulentId = await medewerkerId(consulent);
    const bestaand = zelfdePersoonAls === null ? undefined : persoonVanZaak.get(uniekId(zelfdePersoonAls));
    if (zelfdePersoonAls !== null && bestaand === undefined) {
      throw new Error(`${zelfdePersoonAls} is geen zaak uit het verleden van dit scenario`);
    }
    const persoon = bestaand ?? `P-${id}`;
    await alsBeheerder(gemeente)
      .transaction()
      .execute(async (trx) => {
        await sql`insert into herkomst (id, soort) values (${herkomst}, 'invoer')`.execute(trx);
        if (bestaand === undefined) {
          await sql`
            insert into persoon (id, achternaam, gegevens_herkomst)
            values (${persoon}, 'Synthetisch', ${herkomst})`.execute(trx);
        }
        await sql`
          insert into melding (id, meldingsdatum, toegewezen_aan, status, team, hulpvraag)
          values (${id}, ${laatsteWijziging}::date - 35, ${consulentId}, 'afgerond', ${idVanTeam(team)},
            ${HULPVRAAG_UIT_HET_VERLEDEN})`.execute(trx);
        await sql`
          insert into betrokkenheid (melding, persoon, rol, koppelgrond, koppelherkomst)
          values (${id}, ${persoon}, 'cliënt', 'zonder BSN', ${herkomst})`.execute(trx);
        await sql`
          insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
          values (${aanvraag}, ${id}, 'begeleiding', ${laatsteWijziging}::date - 7, 'portaal',
            ${bekendgemaakt}::timestamptz - interval '7 days')`.execute(trx);
        await sql`
          insert into conceptbeschikking (aanvraag, volgnummer, opgeslagen_door, opgeslagen_op)
          values (${aanvraag}, 1, ${consulentId}, ${bekendgemaakt}::timestamptz)`.execute(trx);
        await sql`
          insert into aanbieding (aanvraag, volgnummer, aangeboden_door, aangeboden_op)
          values (${aanvraag}, 1, ${consulentId}, ${bekendgemaakt}::timestamptz)`.execute(trx);
        await sql`
          insert into beschikking (aanvraag, volgnummer, inhoud, sjabloonversie, toets, dagtekening, bekendgemaakt_op,
            vastgesteld_door)
          values (${aanvraag}, 1, jsonb_build_object('synthetisch', true), 'testgegeven', 'nooit',
            ${laatsteWijziging}::date, ${bekendgemaakt}::timestamptz, ${consulentId})`.execute(trx);
        await sql`
          insert into audit (tijdstip, gemeente, actor, actortype, handeling, objecttype, object_id, doel) values
            (${bekendgemaakt}::timestamptz - interval '35 days', ${gemeente}, ${consulentId}, 'medewerker',
              'melding indienen', 'melding', ${id}, 'besluit nemen'),
            (${bekendgemaakt}::timestamptz, ${gemeente}, ${consulentId}, 'medewerker',
              'vaststellen', 'beschikking', ${aanvraag}, 'besluit nemen')`.execute(trx);
      });
    persoonVanZaak.set(id, persoon);
    return { zaak: id, laatsteWijziging };
  }

  async vernietig(gemeente: string, zaken: readonly string[]): Promise<Vernietigingsrun> {
    // Nooit zonder --zaak: het commando zou dan elke zaak met akkoord in de gedeelde database vernietigen (LES-0011).
    if (zaken.length === 0) throw new Error('Het vernietigen in een scenario noemt altijd zijn eigen zaken');
    const argumenten = [VERNIETIGER, gemeentecode(gemeente), '--voer-uit', ...zaken.map((z) => `--zaak=${z}`)];
    return new Promise((klaar, mislukt) => {
      execFile(process.execPath, argumenten, { env: process.env, timeout: 20_000 }, (fout, stdout, stderr) => {
        const uitvoer = `${stdout}${stderr}`;
        if (fout === null) klaar({ status: 0, uitvoer });
        else if (typeof fout.code === 'number') klaar({ status: fout.code, uitvoer });
        else mislukt(new Error(`Het commando dat vernietigt startte niet (pnpm build?): ${fout.message}`));
      });
    });
  }

  async restVanDeZaak(
    gemeente: string,
    zaak: string,
  ): Promise<{ melding: boolean; aanvraag: boolean; beschikking: boolean; persoon: boolean }> {
    const persoon = persoonVanZaak.get(zaak);
    if (persoon === undefined) throw new Error(`${zaak} is geen zaak uit het verleden van dit scenario`);
    const aanvraag = aanvraagBijZaak(zaak);
    const { rows } = await sql<{ melding: boolean; aanvraag: boolean; beschikking: boolean; persoon: boolean }>`
      select exists (select from melding where id = ${zaak}) as melding,
        exists (select from aanvraag where id = ${aanvraag}) as aanvraag,
        exists (select from beschikking where aanvraag = ${aanvraag}) as beschikking,
        exists (select from persoon where id = ${persoon}) as persoon`.execute(alsBeheerder(gemeentecode(gemeente)));
    const rest = rows[0];
    if (!rest) throw new Error('De database gaf geen antwoord over de zaak');
    return rest;
  }

  async verklaringVanVernietiging(gemeente: string, zaak: string): Promise<Verklaring | null> {
    const { rows } = await sql<{ categorie: string; akkoord_door: string; tekst: string }>`
      select categorie, akkoord_door, to_jsonb(v)::text as tekst
      from vernietigingsverklaring v where zaak = ${zaak}`.execute(alsBeheerder(gemeentecode(gemeente)));
    if (rows.length > 1) throw new Error(`Meer dan één verklaring van vernietiging voor ${zaak}`);
    const rij = rows[0];
    return rij ? { categorie: rij.categorie, akkoordDoor: rij.akkoord_door, tekst: rij.tekst } : null;
  }

  async auditOverDeZaak(gemeente: string, zaak: string): Promise<readonly AuditregelOverDeZaak[]> {
    const rijen = await alsBeheerder(gemeentecode(gemeente))
      .selectFrom('audit')
      .select(['handeling', 'doel', 'actortype', 'tijdstip'])
      .where('object_id', 'in', [zaak, aanvraagBijZaak(zaak)])
      .orderBy('id')
      .execute();
    return rijen.map((r) => ({ handeling: r.handeling, doel: r.doel, actortype: r.actortype, tijdstip: r.tijdstip }));
  }

  idVanMedewerker(medewerker: string): Promise<string> {
    return medewerkerId(medewerker);
  }

  bsnVan(inwoner: string): string {
    return bsnVan(inwoner);
  }

  async kennisgeverOverHetBericht(
    gemeente: string,
    bericht: string,
    wachtMs: number,
  ): Promise<readonly { handeling: string; doel: string }[]> {
    const tot = Date.now() + wachtMs;
    for (;;) {
      const rijen = await database(gemeentecode(gemeente))
        .selectFrom('audit')
        .select(['handeling', 'doel'])
        .where('actortype', '=', 'systeem')
        .where('object_id', '=', bericht)
        .where('handeling', 'like', 'kennisgeving %')
        .orderBy('id')
        .execute();
      if (rijen.length > 0 || Date.now() >= tot) return rijen;
      await new Promise((klaar) => setTimeout(klaar, 250));
    }
  }

  async auditOverDeKennisgevingSinds(
    gemeente: string,
    merkteken: string,
    inwoner: string,
  ): Promise<readonly { handeling: string; doel: string; tijdstip: Date }[]> {
    const db = database(gemeentecode(gemeente));
    const persoon = await db.selectFrom('persoon').select('id').where('bsn', '=', bsnVan(inwoner)).executeTakeFirst();
    if (!persoon) return [];
    return db
      .selectFrom('audit')
      .select(['handeling', 'doel', 'tijdstip'])
      .where('objecttype', '=', 'kennisgeving')
      .where('object_id', '=', persoon.id)
      .where('id', '>', merkteken)
      .orderBy('id')
      .execute();
  }

  async auditNoemtHetAdresSinds(gemeente: string, merkteken: string, inwoner: string): Promise<boolean> {
    const adres = `%${eigenAdres(inwoner)}%`;
    const rij = await database(gemeentecode(gemeente))
      .selectFrom('audit')
      .select('id')
      .where('id', '>', merkteken)
      .where((eb) =>
        eb.or([
          eb('actor', 'ilike', adres),
          eb('handeling', 'ilike', adres),
          eb('object_id', 'ilike', adres),
          eb('doel', 'ilike', adres),
        ]),
      )
      .executeTakeFirst();
    return rij !== undefined;
  }

  async mailsAanHetEigenAdres(inwoner: string): Promise<readonly { onderwerp: string; tekst: string }[]> {
    // De HTTP-API van Mailpit (ADR-0031): zoeken op de ontvanger, dan per bericht het onderwerp en de tekst.
    const basis = omgeving('MAILPIT_URL');
    const zoek = await fetch(
      new URL(`/api/v1/search?query=${encodeURIComponent(`to:"${eigenAdres(inwoner)}"`)}`, basis),
    );
    if (!zoek.ok) throw new Error(`Mailpit zoeken: ${zoek.status}`);
    const { messages } = (await zoek.json()) as { messages: { ID: string }[] };
    return Promise.all(
      messages.map(async ({ ID }) => {
        const antwoord = await fetch(new URL(`/api/v1/message/${encodeURIComponent(ID)}`, basis));
        if (!antwoord.ok) throw new Error(`Mailpit bericht: ${antwoord.status}`);
        const { Subject, Text } = (await antwoord.json()) as { Subject: string; Text: string };
        return { onderwerp: Subject, tekst: Text };
      }),
    );
  }

  auditOverContactmoment(gemeente: string, contactmoment: string): Promise<readonly AuditregelOverMelding[]> {
    return auditOver(gemeente, contactmoment, contactmoment);
  }

  async auditregels(gemeente: string, consulent: string): Promise<readonly Auditregel[]> {
    const consulentId = await gebruikerId(gemeenteVan(consulent), gebruikersnaam(consulent));
    const rijen = await database(gemeentecode(gemeente))
      .selectFrom('audit')
      .select(['object_id', 'handeling', 'doel', 'tijdstip'])
      .where('actor', '=', consulentId)
      .execute();
    return rijen
      .filter((r) => isVanDitScenario(r.object_id))
      .map((r) => ({
        melding: idUitSpecificatie(r.object_id),
        handeling: r.handeling,
        doel: r.doel,
        tijdstip: r.tijdstip,
      }));
  }
}

/** De zaak uit het verleden is uitgezonderd van vernietigen tot en met deze dag (GC-267), zonder dat een teamleider dat deed. */
export async function zetUitzonderingVanDeZaakKlaarAlsTestgegeven(
  gemeente: string,
  zaak: string,
  einddatum: string,
): Promise<void> {
  await sql`
    insert into vernietigingsoordeel (zaak, oordeel, reden, einddatum, door, tijdstip, laatste_wijziging)
    select m.id, 'uitzondering', 'Er loopt een klacht', ${einddatum}::date, 'u-testgegeven', now(), max(b.dagtekening)
    from melding m join aanvraag a on a.melding = m.id join beschikking b on b.aanvraag = a.id
    where m.id = ${zaak} group by m.id`.execute(alsBeheerder(gemeentecode(gemeente)));
}

/** Het gebouwde beheercommando dat vernietigt (ADR-0041, optie 6A): `pnpm build` gaat eraan vooraf. */
const VERNIETIGER = fileURLToPath(new URL('../../../apps/api/dist/vernietiger/main.js', import.meta.url));

/** De persoon bij een zaak uit het verleden, per ID van de zaak; uniek per scenario, dus nooit op te ruimen. */
const persoonVanZaak = new Map<string, string>();
const aanvraagBijZaak = (zaak: string): string => `A-${zaak}`;

/** Zonder iets waaraan de zaak te herkennen is: zo is te toetsen dat de vernietigingslijst geen inhoud toont. */
export const HULPVRAAG_UIT_HET_VERLEDEN = 'Synthetisch: hulp bij het huishouden, uit een zaak van jaren geleden.';

/** De dag van vandaag in Nederland, zoveel jaar terug (JJJJ-MM-DD); 29 februari wordt 28 februari. */
function dagJarenGeleden(jaren: number): string {
  const [jaar, maand, dag] = vandaagInNederland().split('-');
  return `${Number(jaar) - jaren}-${maand}-${maand === '02' && dag === '29' ? '28' : dag}`;
}

/** Een vaste meldingsdatum voor een melding van een inwoner zonder datum in de specificatie (testen.md: geen klok). */
const STANDAARD_MELDINGSDATUM_VOOR_EEN_ZAAK = '2026-11-02';

/** Een synthetische hulpvraag, herkenbaar per melding (testen.md). */
const hulpvraagBij = (melding: string): string =>
  `Synthetisch: hulp bij het huishouden, gevraagd bij ${uniekId(melding)}.`;

/** De gemeente waar een melding van dit scenario staat. */
/**
 * De laatste dag om aan te vullen was gisteren (R-090; R-094 van jeugd): de vraag schuift in haar geheel terug. Het tijdstip schuift mee in Nederlandse
 * tijd, want de dag van vragen hoort erbij. Als beheerrol: de app-rol mag een vraag niet wijzigen.
 */
export async function laatAanvulvraagVerstrijken(
  gemeente: string,
  tabel: 'aanvulverzoek' | 'jeugdaanvulverzoek',
  welke: RawBuilder<unknown>,
): Promise<void> {
  const gewijzigd = await sql`
    with terug as (
      select (uiterlijk - (now() at time zone 'Europe/Amsterdam')::date + 1) as dagen from ${sql.table(tabel)} where ${welke}
    )
    update ${sql.table(tabel)}
    set gevraagd_op = gevraagd_op - dagen,
      uiterlijk = uiterlijk - dagen,
      tijdstip = ((tijdstip at time zone 'Europe/Amsterdam') - make_interval(days => dagen)) at time zone 'Europe/Amsterdam'
    from terug
    where ${welke}`.execute(alsBeheerder(gemeente));
  if (gewijzigd.numAffectedRows !== 1n) throw new Error(`Geen vraag om een aanvulling in ${gemeente}`);
}

async function gemeenteVanMelding(id: string): Promise<string> {
  for (const gemeente of omgeving('GEMEENTEN').split(',')) {
    const rij = await alsBeheerder(gemeente).selectFrom('melding').select('id').where('id', '=', id).executeTakeFirst();
    if (rij) return gemeente;
  }
  throw new Error(`Geen gemeente kent ${id}`);
}

/**
 * Elke auditregel over een object (de melding zelf, of een document erbij), met wie het deed gezien vanuit de melding:
 * het systeem, de cliënt van de melding of een ander.
 */
async function auditOver(gemeente: string, melding: string, object: string): Promise<readonly AuditregelOverMelding[]> {
  const db = database(gemeentecode(gemeente));
  const cliënten = (
    await db
      .selectFrom('betrokkenheid')
      .select('persoon')
      .where('melding', '=', melding)
      .where('rol', '=', 'cliënt')
      .execute()
  ).map((r) => r.persoon);
  const rijen = await db
    .selectFrom('audit')
    .select(['actor', 'actortype', 'handeling', 'doel', 'tijdstip'])
    .where('object_id', '=', object)
    .execute();
  return rijen.map((r) => ({
    handeling: r.handeling,
    doel: r.doel,
    door: r.actortype === 'systeem' ? 'het systeem' : cliënten.includes(r.actor) ? 'de cliënt' : 'een ander',
    tijdstip: r.tijdstip,
  }));
}

/**
 * Het bericht bij een verstrekte versie van het verslag (R-014, R-021; ADR-0031 en ADR-0028, aanvullingen 2026-12-06),
 * als synthetisch testgegeven voor de toegankelijkheidscheck van het portaal. De API maakt het bij verstrekken en
 * verwerken; de testgegevens hierboven zetten de versie zelf klaar, dus ook het bericht. Zoals de API het schrijft: een
 * verwijzing naar de versie, geen onderwerpen, toegankelijk op het tijdstip van verstrekken van die versie. Een eigen
 * willekeurig ID (KG11). Als beheerrol, zonder auditregel, net als de andere testgegevens. Met SQL, zodat het schema
 * van deze driver niet verandert. Geeft het ID van het bericht.
 */
export async function berichtBijVerslagAlsTestgegeven(
  gemeente: string,
  melding: string,
  versie: number,
): Promise<string> {
  const db = alsBeheerder(gemeentecode(gemeente));
  const id = `B-${randomUUID()}`;
  await sql`
    insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op, verslag, versie)
    select ${id}, v.verstrekt_aan, ${melding}, 'verslag',
      jsonb_build_object('verslag', v.verslag, 'versie', v.versie,
        'verstrektOp', to_char(v.verstrekt_op at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
      v.verstrekt_op, v.verslag, v.versie
    from verslagversie v join verslag s on s.id = v.verslag
    where s.melding = ${melding} and v.versie = ${versie}`.execute(db);
  return id;
}
