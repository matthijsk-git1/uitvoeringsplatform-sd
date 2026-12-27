import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesCategorieen } from '../archief/adapters/database/bewaring-opslag.js';
import { leesInkomenscategorieen } from '../inkomen/adapters/database/bewaring-opslag.js';
import { zetBewaartermijnen } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0110 from './migraties/0110-bewaartermijn-inkomen.js';
import type { BewaarcategorieTabel, Schema } from './schema.js';

// Migratie 0110 (R-071 van inkomen; ADR-0040, aanvulling 2026-12-27; V-I15): bewaartermijnen voor Inkomen, ook in weken. Als beheerrol in een transactie die altijd
// teruggaat (LES-0011).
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

/** De fout van deze rij, of leeg als ze er mag staan; daarna is ze er niet. */
async function foutBij(
  trx: Transaction<Schema>,
  anders: Partial<Record<keyof BewaarcategorieTabel, string | number | null>>,
): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const uitkomst = await trx
    .insertInto('bewaarcategorie')
    .values({
      nummer: '9.9',
      omschrijving: 'Synthetisch',
      bewaartermijn_jaren: null,
      bewaartermijn_weken: null,
      grondslag: 'Synthetisch',
      resultaat: 'verstrekt',
      domein: 'inkomen',
      ...anders,
    } as never)
    .execute()
    .then(
      () => '',
      (f: unknown) => String(f),
    );
  await sql`rollback to savepoint poging`.execute(trx);
  return uitkomst;
}
const termijnen = async (trx: Transaction<Schema>) =>
  (await leesInkomenscategorieen(trx)).map((c) => [c.nummer, c.resultaat, c.termijn]).sort();

describe('migratie 0110: de bewaartermijnen van Inkomen', () => {
  it('drie termijnen naast elkaar (B-052); die van de Wmo en Jeugd zijn zoals ze waren', async () => {
    await inTransactie(async (trx) => {
      // Een gemeente die ze niet inrichtte, heeft er geen (V-I15, punt 4).
      expect(await termijnen(trx)).toEqual([]);
      await zetBewaartermijnen(trx);
      expect(await termijnen(trx)).toEqual([
        ['8.1', 'verstrekt', { jaren: 10 }],
        ['8.2', 'afgewezen', { jaren: 5 }],
        ['8.4.1', 'afgebroken', { weken: 6 }],
      ]);
      const anderen = [...(await leesCategorieen(trx, 'wmo')), ...(await leesCategorieen(trx, 'jeugd'))];
      expect(anderen.map((c) => [c.nummer, c.bewaartermijnJaren])).toEqual([
        ['8.1.1', 15],
        ['8.1.2', 20],
      ]);
    });
  });

  it('een termijn staat er in jaren of in weken, en per resultaat hoogstens één keer', async () => {
    await inTransactie(async (trx) => {
      await zetBewaartermijnen(trx);
      expect(await foutBij(trx, { bewaartermijn_jaren: 10 })).toContain('een_per_resultaat');
      await trx.deleteFrom('bewaarcategorie').execute();
      expect(await foutBij(trx, { bewaartermijn_jaren: 10 })).toBe('');
      expect(await foutBij(trx, { bewaartermijn_weken: 6 })).toBe('');
      expect(await foutBij(trx, {})).toContain('termijn_geldig');
      expect(await foutBij(trx, { bewaartermijn_jaren: 10, bewaartermijn_weken: 6 })).toContain('termijn_geldig');
      for (const nul of [{ bewaartermijn_jaren: 0 }, { bewaartermijn_weken: 0 }])
        expect(await foutBij(trx, nul)).toContain('termijn_geldig');
    });
  });

  it('bij de Wmo en Jeugd alleen "verstrekt", en in jaren', async () => {
    await inTransactie(async (trx) => {
      await trx.deleteFrom('bewaarcategorie').execute();
      for (const domein of ['wmo', 'jeugd']) {
        expect(await foutBij(trx, { domein, bewaartermijn_jaren: 15 })).toBe('');
        expect(await foutBij(trx, { domein, bewaartermijn_weken: 6 })).toContain('resultaat_geldig');
        expect(await foutBij(trx, { domein, bewaartermijn_jaren: 5, resultaat: 'afgewezen' })).toContain(
          'resultaat_geldig',
        );
      }
      expect(await foutBij(trx, { bewaartermijn_jaren: 5, resultaat: 'ingetrokken' })).toContain('resultaat_geldig');
      expect(await foutBij(trx, { bewaartermijn_jaren: 5, domein: 'participatie' })).toContain('domein_geldig');
    });
  });

  it('up mag twee keer en laat een aangepaste termijn staan; na down is alleen Inkomen weg', async () => {
    await inTransactie(async (trx) => {
      await zetBewaartermijnen(trx);
      await trx.updateTable('bewaarcategorie').set({ bewaartermijn_jaren: 12 }).where('nummer', '=', '8.1').execute();
      await m0110.up(trx);
      expect((await termijnen(trx))[0]).toEqual(['8.1', 'verstrekt', { jaren: 12 }]);
      await m0110.down(trx);
      await m0110.down(trx);
      const { rows } = await sql<{ nummer: string }>`select nummer from bewaarcategorie order by nummer`.execute(trx);
      expect(rows.map((r) => r.nummer)).toEqual(['8.1.1', '8.1.2']);
      await m0110.up(trx);
      await zetBewaartermijnen(trx);
      expect(await termijnen(trx)).toHaveLength(3);
    });
  });
});
