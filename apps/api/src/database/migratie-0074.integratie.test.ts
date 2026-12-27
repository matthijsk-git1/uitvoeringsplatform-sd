import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0074 from './migraties/0074-app-leest-uitkomst-kennisgeving.js';
import type { Schema } from './schema.js';

// Migratie 0074 (R-021; ADR-0031, aanvulling 2026-12-25; AUD-045): de app-rol leest van een poging alleen het bericht en de uitkomst, en
// up en down zijn herhaalbaar (LES-0014). Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** De kolommen van een poging die de app-rol mag lezen, en wat ze verder met de tabel mag. */
async function rechten(trx: Transaction<Schema>): Promise<{ lezen: string[]; schrijven: string[] }> {
  const lezen = await sql<{ kolom: string }>`
    select column_name as kolom from information_schema.columns
    where table_schema = 'public' and table_name = 'kennisgevingverzending'
      and has_column_privilege('app_vlietdorp', 'kennisgevingverzending', column_name, 'SELECT')
    order by 1`.execute(trx);
  const schrijven = await sql<{ recht: string }>`
    select p as recht from unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
    where has_table_privilege('app_vlietdorp', 'kennisgevingverzending', p)`.execute(trx);
  return { lezen: lezen.rows.map((r) => r.kolom), schrijven: schrijven.rows.map((r) => r.recht) };
}

describe('migratie 0074: de app-rol leest de uitkomst van een kennisgeving', () => {
  it('alleen bericht en uitkomst, en ze schrijft niets; up en down mogen twee keer', async () => {
    await expect(
      db.transaction().execute(async (trx) => {
        const met = { lezen: ['bericht', 'uitkomst'], schrijven: [] };
        expect(await rechten(trx)).toEqual(met);
        await m0074.up(trx);
        expect(await rechten(trx)).toEqual(met);
        await m0074.down(trx);
        await m0074.down(trx);
        expect(await rechten(trx)).toEqual({ lezen: [], schrijven: [] });
        await m0074.up(trx);
        expect(await rechten(trx)).toEqual(met);
        throw new TerugDraaien();
      }),
    ).rejects.toBeInstanceOf(TerugDraaien);
  });
});
