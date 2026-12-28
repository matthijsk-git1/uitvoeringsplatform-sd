import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase, maakJeugdLeeg, zetJeugdaanvraagKlaar } from '../testhulp/jeugd.testhulp.js';
import * as m0063 from './migraties/0063-inzending.js';
import type { Schema } from './schema.js';

// Migratie 0063 (ADR-0046): de sleutel van een inzending is uniek en mag leeg zijn, de app-rol wijzigt haar niet, en up en down
// zijn herhaalbaar (LES-0014). Als beheerrol in een transactie die altijd teruggaat (LES-0011).
// Zonder die van Inkomen: haar tabel kreeg de sleutel in migratie 0089, en haar test toetst die.
const TABELLEN = ['melding', 'jeugdaanvraag', 'correctieverzoek', 'document'];
const SLEUTEL = '3f2c1a90-7c55-4c1e-9a53-0d8f1f6f2b11';
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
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

async function kolommen(trx: Transaction<Schema>): Promise<string[]> {
  const { rows } = await sql<{ tabel: string }>`
    select table_name as tabel from information_schema.columns
    where table_schema = 'public' and column_name = 'inzending' and is_nullable = 'YES'
      and table_name not like 'inkomen%'
    order by table_name`.execute(trx);
  return rows.map((r) => r.tabel);
}

describe('migratie 0063: de sleutel van een inzending', () => {
  it('de app-rol leest de sleutel en voegt haar toe, en wijzigt haar niet; geen andere rol mag erbij', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const { rows } = await sql<{ recht: string }>`
        select distinct rol || ' ' || lower(p) as recht
        from unnest(array['app', 'kennisgever', 'ketenverzender', 'teambeheer', 'vernietiger']) rol,
          unnest(array['SELECT', 'INSERT', 'UPDATE']) p,
          unnest(${sql.val(TABELLEN)}::text[]) tabel
        where has_column_privilege(rol || '_vlietdorp', tabel, 'inzending', p)
        order by 1`.execute(trx);
      expect(rows.map((r) => r.recht)).toEqual(['app insert', 'app select']);
    });
  });

  it('dezelfde sleutel mag één keer; zonder sleutel mag alles', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await maakJeugdLeeg(trx);
      for (const run of ['0063a', '0063b', '0063c']) await zetJeugdaanvraagKlaar(trx, run);
      const metSleutel = (id: string) =>
        sql`update jeugdaanvraag set inzending = ${SLEUTEL} where id = ${id}`.execute(trx);
      await metSleutel('JA-0063a');
      await expect(metSleutel('JA-0063b')).rejects.toMatchObject({ constraint: 'jeugdaanvraag_inzending' });
    });
  });

  it('elke tabel heeft haar eigen unieke index, met de naam die de opslag herkent', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const { rows } = await sql<{ index: string }>`
        select c.relname as index from pg_index i join pg_class c on c.oid = i.indexrelid
        where i.indisunique and c.relname like '%\\_inzending'
          and c.relname not like 'inkomen%' order by 1`.execute(trx);
      expect(rows.map((r) => r.index)).toEqual(TABELLEN.map((t) => `${t}_inzending`).sort());
    });
  });

  it('up en down mogen allebei twee keer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0063.up(trx);
      expect(await kolommen(trx)).toEqual([...TABELLEN].sort());
      await m0063.down(trx);
      await m0063.down(trx);
      expect(await kolommen(trx)).toEqual([]);
      await m0063.up(trx);
      expect(await kolommen(trx)).toEqual([...TABELLEN].sort());
    });
  });
});
