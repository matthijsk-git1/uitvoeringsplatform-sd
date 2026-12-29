import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0127 from './migraties/0127-naam-van-de-beheerder.js';
import type { Schema } from './schema.js';

// Migratie 0127 (R-023; ADR-0034, aanvulling 2026-12-29): de naam van wie beheert of goedkeurt. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
// Synthetisch.
const ROLLEN = ['app', 'inkomen', 'teambeheer', 'ketenverzender', 'vernietiger', 'kennisgever', 'betaler'];
const ID = `u-beheerder-${randomUUID().slice(0, 8)}`;
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const inTransactie = async (werk: (trx: Transaction<Schema>) => Promise<void>) =>
  expect(
    db.transaction().execute(async (trx) => {
      await werk(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);

async function fout(trx: Transaction<Schema>, stap: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const uitkomst = await stap().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return uitkomst;
}

const voegToe = (trx: Transaction<Schema>, id: string, weergavenaam: string) =>
  trx.insertInto('beheerdernaam').values({ id, weergavenaam }).execute();

describe('migratie 0127: de naam van de beheerder', () => {
  it('alleen het beheer leest en voegt toe, en wijzigt alleen de naam', async () => {
    const tabel = await sql<{ recht: string }>`
      select r || ' ' || p collate "C" as recht from unnest(${sql.val(ROLLEN)}::text[]) r,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where has_table_privilege(r || '_vlietdorp', 'beheerdernaam', p) order by 1`.execute(db);
    expect(tabel.rows.map((r) => r.recht)).toEqual(['teambeheer INSERT', 'teambeheer SELECT']);
    const kolommen = await sql<{ recht: string }>`
      select r || ' ' || a.attname as recht from unnest(${sql.val(ROLLEN)}::text[]) r, pg_attribute a
      where a.attrelid = 'beheerdernaam'::regclass and a.attnum > 0
        and has_column_privilege(r || '_vlietdorp', a.attrelid, a.attnum, 'UPDATE')`.execute(db);
    expect(kolommen.rows.map((r) => r.recht)).toEqual(['teambeheer weergavenaam']);
  });

  it('een naam heeft 1 tot en met 200 tekens', async () => {
    await inTransactie(async (trx) => {
      expect(await fout(trx, () => voegToe(trx, ID, 'x'.repeat(200)))).toBe('');
      for (const naam of ['', '  ', 'x'.repeat(201)]) {
        expect(await fout(trx, () => voegToe(trx, ID, naam))).toContain('weergavenaam_geldig');
      }
    });
  });

  it('op en terug mogen twee keer; nog eens op laat de namen staan', async () => {
    await inTransactie(async (trx) => {
      await m0127.down(trx);
      await m0127.down(trx);
      await m0127.up(trx);
      await voegToe(trx, ID, 'Bram Synthetisch');
      await m0127.up(trx);
      expect(await trx.selectFrom('beheerdernaam').selectAll().execute()).toEqual([
        { id: ID, weergavenaam: 'Bram Synthetisch' },
      ]);
    });
  });
});
