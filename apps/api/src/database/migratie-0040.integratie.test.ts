import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0040 from './migraties/0040-instemming-bij-het-aanvragen.js';
import type { Schema } from './schema.js';

// Migratie 0040 (R-025; ADR-0037, aanvulling 2026-12-20): de instemming met het portaal kan ook bij het aanvragen
// worden gegeven. Dat up herhaalbaar is en down terug kan (LES-0014), en welke herkomst de check toelaat. Als
// beheerrol in een transactie die altijd teruggaat (LES-0011). Wat de use case ermee doet:
// `wmo-aanvraag/aanvraag.integratie.test.ts`.
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);

let db: Kysely<Schema>;

beforeAll(() => {
  const vlietdorp = configuratie.gemeenten.find((g) => g.gemeente === 'vlietdorp');
  if (!vlietdorp) throw new Error('Geen verbinding voor vlietdorp');
  db = maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: vlietdorp.database,
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    vlietdorp.gemeente,
  );
});

afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

async function inTerugdraaiendeTransactie(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

/**
 * Voegt een instemming toe bij een persoon die niet bestaat, binnen een savepoint: de check gaat voor de verwijzing
 * naar de persoon, en een fout breekt de transactie van de test niet af.
 */
async function voegToe(trx: Transaction<Schema>, herkomst: string): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const uitkomst = await sql`insert into instemming_portaal (persoon, tijdstip, herkomst)
      values ('00000000-0000-4000-8000-000000000000', now(), ${herkomst})`
    .execute(trx)
    .then(
      () => '',
      (fout: unknown) => String(fout),
    );
  await sql`rollback to savepoint poging`.execute(trx);
  return uitkomst;
}

describe('migratie 0040: instemmen met het portaal bij het aanvragen', () => {
  it('de check laat beide herkomsten toe en weigert een andere', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      // Toegelaten door de check: dan weigert pas de verwijzing naar de persoon.
      expect(await voegToe(trx, 'aanvragen in het portaal')).not.toContain('instemming_portaal_herkomst_geldig');
      expect(await voegToe(trx, 'melden in het portaal')).not.toContain('instemming_portaal_herkomst_geldig');
      expect(await voegToe(trx, 'aan de balie')).toContain('instemming_portaal_herkomst_geldig');
    });
  });

  it('up mag twee keer; down zet de check van migratie 0011 terug en mag ook twee keer (LES-0014)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      // Zoals vóór migratie 0060: een latere instemming van een andere test houdt de check van 0040 anders tegen (LES-0011).
      await sql`delete from instemming_portaal where herkomst = 'later in het portaal'`.execute(trx);
      await m0040.up(trx);
      await m0040.up(trx);
      expect(await voegToe(trx, 'aanvragen in het portaal')).not.toContain('instemming_portaal_herkomst_geldig');

      await m0040.down(trx);
      await m0040.down(trx);
      expect(await voegToe(trx, 'aanvragen in het portaal')).toContain('instemming_portaal_herkomst_geldig');
      expect(await voegToe(trx, 'melden in het portaal')).not.toContain('instemming_portaal_herkomst_geldig');
    });
  });
});
