import { Migrator } from 'kysely/migration';
import type { BeheerConfiguratie, Configuratie } from '../gemeente/configuratie.js';
import type { GemeenteId } from '../gemeente/gemeente.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { migraties } from './migraties/index.js';

export interface MigratieUitkomst {
  gemeente: GemeenteId;
  uitgevoerd: string[];
  fout: string | undefined;
}

/** Migreert elke gemeentedatabase als beheerrol, een voor een (ADR-0012). */
export async function migreerAlleGemeenten(
  configuratie: Configuratie,
  beheer: BeheerConfiguratie,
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
      const { error, results } = await new Migrator({ db, provider: migraties }).migrateToLatest();
      uitkomsten.push({
        gemeente: g.gemeente,
        uitgevoerd: (results ?? []).filter((r) => r.status === 'Success').map((r) => r.migrationName),
        fout: error === undefined ? undefined : error instanceof Error ? error.message : String(error),
      });
    } finally {
      await db.destroy();
    }
  }
  return uitkomsten;
}
