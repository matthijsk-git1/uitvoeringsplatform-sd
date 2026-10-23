import { type ColumnType, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import { type Auditregel, BeheerTestgegevens, type Teamrol } from '../../dsl/poorten.ts';
import { gebruikerId, herstelRollen, voegRolToe } from '../api/aanmelden.ts';
import {
  gebruikersnaam,
  gemeentecode,
  gemeenteVan,
  gemeenteVanTeam,
  idUitSpecificatie,
  isVanDitScenario,
  legTeamVast,
  legVast,
  omgeving,
  uniekId,
} from '../context.ts';

// Database-driver (ADR-0016): synthetische meldingen erin en de audittrail uitlezen, als
// app-rol van de gemeente, net als de API (ADR-0012). Teams en lidmaatschappen mag de app-rol
// alleen lezen (ADR-0020); die zet de driver klaar als beheerrol.

interface Schema {
  melding: {
    id: string;
    meldingsdatum: string;
    toegewezen_aan: string | null;
    team: string;
    status: ColumnType<string, string | undefined, string>;
  };
  audit: { actor: string; handeling: string; object_id: string; doel: string; tijdstip: Date };
  team: { id: string; naam: string };
  teamlid: { team: string; medewerker: string; rol: string };
  betrokkenheid: { melding: string; persoon: string; rol: string };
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
  versieonderwerp: {
    verslag: string;
    versie: number;
    letter: string;
    inhoud: string | null;
    niet_van_toepassing_reden: string | null;
    herkomst: string | null;
  };
}

// Een stap die geen team noemt, legt de melding bij het standaardteam uit migratie 0004
// (ADR-0020); zo blijft werkvoorraad.feature ongewijzigd geldig.
const STANDAARDTEAM = 'standaard';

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
function alsBeheerder(gemeente: string): Kysely<Schema> {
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

const medewerkerId = (medewerker: string): Promise<string> =>
  gebruikerId(gemeenteVan(medewerker), gebruikersnaam(medewerker));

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

  async werktOokAlsConsulent(medewerker: string): Promise<void> {
    await voegRolToe(gemeenteVan(medewerker), gebruikersnaam(medewerker), 'consulent');
  }

  async teamBestaat(team: string, gemeente: string): Promise<void> {
    legTeamVast(team, gemeente);
    await alsBeheerder(gemeentecode(gemeente))
      .insertInto('team')
      .values({ id: uniekId(team), naam: team })
      .execute();
  }

  async wordtLid(medewerker: string, team: string, rol: Teamrol): Promise<void> {
    const gemeente = gemeenteVanTeam(team);
    if (gemeenteVan(medewerker) !== gemeente) throw new Error(`${medewerker} werkt niet voor de gemeente van ${team}`);
    await alsBeheerder(gemeente)
      .insertInto('teamlid')
      .values({ team: uniekId(team), medewerker: await medewerkerId(medewerker), rol })
      .execute();
  }

  async verlaatTeam(medewerker: string, team: string): Promise<void> {
    await alsBeheerder(gemeenteVanTeam(team))
      .deleteFrom('teamlid')
      .where('team', '=', uniekId(team))
      .where('medewerker', '=', await medewerkerId(medewerker))
      .execute();
  }

  async legMeldingBijTeam(
    melding: string,
    meldingsdatum: string,
    team: string,
    consulent: string | null,
  ): Promise<void> {
    await database(gemeenteVanTeam(team))
      .insertInto('melding')
      .values({
        id: uniekId(melding),
        meldingsdatum,
        toegewezen_aan: consulent === null ? null : await medewerkerId(consulent),
        team: uniekId(team),
      })
      .execute();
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
    await herstelRollen();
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
