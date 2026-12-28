import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0042 from './migraties/0042-taak-niet-verzonden.js';
import type { Schema } from './schema.js';

// Migratie 0042 (R-032; ADR-0038, aanvulling 2026-12-20): een taak `retourbericht` mag de aanleiding
// `niet verzonden` hebben. Dat up herhaalbaar is en down terug kan (LES-0014), en welke aanleiding de check toelaat.
// Als beheerrol in een transactie die altijd teruggaat (LES-0011). Wat de verzender ermee doet: de unittests van
// `wmo-aanvraag/application/ketenverzender.ts`.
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

const CHECK = 'taak_compleet_per_soort';

/**
 * Voegt een taak `retourbericht` toe bij een melding en een bericht die niet bestaan, binnen een savepoint: de check
 * gaat voor de verwijzingen, en een fout breekt de transactie van de test niet af.
 */
async function voegToe(trx: Transaction<Schema>, aanleiding: string): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const uitkomst = await sql`insert into taak (melding, soort, uitgaand_bericht, aanleiding)
      values ('bestaat-niet', 'retourbericht', 'bestaat-niet', ${aanleiding})`
    .execute(trx)
    .then(
      () => '',
      (fout: unknown) => String(fout),
    );
  await sql`rollback to savepoint poging`.execute(trx);
  return uitkomst;
}

describe('migratie 0042: een taak retourbericht met de aanleiding niet verzonden', () => {
  it('de check laat de drie aanleidingen toe en weigert een andere', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      for (const aanleiding of ['afgekeurd', 'uitgebleven', 'niet verzonden']) {
        // Toegelaten door de check: dan weigert pas de verwijzing naar de melding of het bericht.
        const uitkomst = await voegToe(trx, aanleiding);
        expect(uitkomst).not.toBe('');
        expect(uitkomst).not.toContain(CHECK);
      }
      expect(await voegToe(trx, 'kwijtgeraakt')).toContain(CHECK);
    });
  });

  it('up mag twee keer; down zet de check van migratie 0034 terug en mag ook twee keer (LES-0014)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0042.up(trx);
      await m0042.up(trx);
      expect(await voegToe(trx, 'niet verzonden')).not.toContain(CHECK);

      await m0042.down(trx);
      await m0042.down(trx);
      expect(await voegToe(trx, 'niet verzonden')).toContain(CHECK);
      expect(await voegToe(trx, 'uitgebleven')).not.toContain(CHECK);
    });
  });
});
