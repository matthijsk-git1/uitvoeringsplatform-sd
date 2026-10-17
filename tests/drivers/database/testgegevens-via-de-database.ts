import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import { type Auditregel, BeheerTestgegevens } from '../../dsl/poorten.ts';
import { gebruikerId } from '../api/aanmelden.ts';
import {
  gebruikersnaam,
  gemeentecode,
  gemeenteVan,
  idUitSpecificatie,
  isVanDitScenario,
  legVast,
  omgeving,
  uniekId,
} from '../context.ts';

// Database-driver (ADR-0016): synthetische meldingen erin en de audittrail uitlezen, als
// app-rol van de gemeente, net als de API (ADR-0012).

interface Schema {
  melding: { id: string; meldingsdatum: string; toegewezen_aan: string | null; team: string };
  audit: { actor: string; handeling: string; object_id: string; doel: string; tijdstip: Date };
}

// Een stap die geen team noemt, legt de melding bij het standaardteam uit migratie 0004
// (ADR-0020); zo blijft werkvoorraad.feature ongewijzigd geldig.
const STANDAARDTEAM = 'standaard';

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
      }),
    }),
  });
  databases.set(gemeente, nieuw);
  return nieuw;
}

export async function sluitDatabases(): Promise<void> {
  await Promise.all([...databases.values()].map((db) => db.destroy()));
  databases.clear();
}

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
