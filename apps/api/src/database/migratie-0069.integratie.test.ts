import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0069 from './migraties/0069-vernietiger-leest-einddatum.js';
import type { Schema } from './schema.js';

// Migratie 0069 (R-036 van archief; AUD-085): de rol vernietiger_<gemeente> leest de einddatum van een toekenning, en verder niets nieuws. Up is
// herhaalbaar; down kan terug (LES-0014). Als beheerrol in een transactie die altijd teruggaat (LES-0011).
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);

const databases = new Map<string, Kysely<Schema>>();

beforeAll(() => {
  for (const { gemeente, database } of configuratie.gemeenten) {
    databases.set(
      gemeente,
      maakPostgresDatabase(
        {
          host: configuratie.host,
          poort: configuratie.poort,
          database,
          gebruiker: beheer.gebruiker,
          wachtwoord: beheer.wachtwoord,
        },
        gemeente,
      ),
    );
  }
});

afterAll(async () => {
  await Promise.all([...databases.values()].map((db) => db.destroy()));
});

class TerugDraaien extends Error {}

async function inTerugdraaiendeTransactie(
  gemeente: string,
  stappen: (trx: Transaction<Schema>) => Promise<void>,
): Promise<void> {
  const db = databases.get(gemeente);
  if (db === undefined) throw new Error(`Geen verbinding voor ${gemeente}`);
  await expect(
    db.transaction().execute(async (trx) => {
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

/** De kolommen van `toewijzing_aanbieder` die de vernietiger van deze gemeente mag lezen. */
async function leesbaar(trx: Transaction<Schema>, gemeente: string): Promise<string[]> {
  const { rows } = await sql<{ kolom: string }>`
    select column_name as kolom from information_schema.columns
    where table_schema = 'public' and table_name = 'toewijzing_aanbieder'
      and has_column_privilege(${`vernietiger_${gemeente}`}, 'toewijzing_aanbieder', column_name, 'SELECT')
    order by column_name`.execute(trx);
  return rows.map((r) => r.kolom);
}

describe('migratie 0069 (AUD-085)', () => {
  it.each(['vlietdorp', 'heuvelstad'])(
    '%s: de vernietiger leest de einddatum erbij, en geen aanbieder, product of omvang',
    async (gemeente) => {
      await inTerugdraaiendeTransactie(gemeente, async (trx) => {
        await m0069.down(trx);
        await m0069.down(trx);
        expect(await leesbaar(trx, gemeente)).toEqual(['id', 'melding']);

        await m0069.up(trx);
        await m0069.up(trx);
        expect(await leesbaar(trx, gemeente)).toEqual(['einddatum', 'id', 'melding']);
      });
    },
  );
});
