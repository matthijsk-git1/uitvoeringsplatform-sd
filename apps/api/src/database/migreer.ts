import { Migrator } from 'kysely/migration';
import type { BeheerConfiguratie, Configuratie } from '../gemeente/configuratie.js';
import type { GemeenteId } from '../gemeente/gemeente.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { migraties } from './migraties/index.js';

export interface MigratieUitkomst {
  gemeente: GemeenteId;
  uitgevoerd: string[];
  /** De fout zelf; de CLI logt alleen de naam en de code (ADR-0003). */
  fout: unknown;
}

/**
 * Migreert elke gemeentedatabase als beheerrol, een voor een (ADR-0012). Met `tot` alleen tot en met die migratie
 * (of terug); voor de toets van het herstel (`scripts/ci/test-herstel-schema.sh`).
 */
export async function migreerAlleGemeenten(
  configuratie: Configuratie,
  beheer: BeheerConfiguratie,
  tot?: string,
): Promise<MigratieUitkomst[]> {
  const uitkomsten: MigratieUitkomst[] = [];
  for (const g of configuratie.gemeenten) {
    const db = maakPostgresDatabase(
      {
        host: configuratie.host,
        poort: configuratie.poort,
        database: g.database,
        gebruiker: beheer.gebruiker,
        wachtwoord: beheer.wachtwoord,
      },
      g.gemeente,
    );
    try {
      const migrator = new Migrator({ db, provider: migraties });
      const { error, results } = await (tot === undefined ? migrator.migrateToLatest() : migrator.migrateTo(tot));
      uitkomsten.push({
        gemeente: g.gemeente,
        uitgevoerd: (results ?? []).filter((r) => r.status === 'Success').map((r) => r.migrationName),
        fout: error,
      });
    } finally {
      await db.destroy();
    }
  }
  return uitkomsten;
}
