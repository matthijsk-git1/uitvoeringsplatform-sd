import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0111 from './migraties/0111-inkomensbedragen-bekijken.js';
import type { Schema } from './schema.js';

// Migratie 0111 (R-050; ADR-0048, tweede aanvulling 2026-12-26): de beheerder leest de bedragen voor bijzondere bijstand, en verandert er niets aan. Als beheerrol in een
// transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Welke rollen van de toepassing iets met de tabel mogen, en wat. */
async function rechten(trx: Transaction<Schema>): Promise<string[]> {
  const { rows } = await sql<{ recht: string }>`
    select rolname || ' ' || p as recht
    from pg_roles, unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
    where rolname like '%\_vlietdorp' and has_table_privilege(rolname, 'parameter', p)
    order by 1`.execute(trx);
  return rows.map((r) => r.recht);
}

it('alleen het beheer komt erbij, en alleen om te lezen; up en down mogen twee keer', async () => {
  await expect(
    db.transaction().execute(async (trx) => {
      const met = ['inkomen_vlietdorp SELECT', 'teambeheer_vlietdorp SELECT'];
      expect(await rechten(trx)).toEqual(met);
      await m0111.up(trx);
      expect(await rechten(trx)).toEqual(met);
      await m0111.down(trx);
      await m0111.down(trx);
      expect(await rechten(trx)).toEqual(met.slice(0, 1));
      await m0111.up(trx);
      expect(await rechten(trx)).toEqual(met);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
});
