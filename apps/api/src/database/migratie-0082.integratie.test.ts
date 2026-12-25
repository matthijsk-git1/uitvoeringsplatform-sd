import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0082 from './migraties/0082-geen-dubbele-persoon.js';
import type { Schema } from './schema.js';

// Migratie 0082 (R-006; ADR-0029, aanvulling 2026-12-25; AUD-076): bij een mogelijke dubbele persoon alleen een reden uit de vaste lijst. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
const run = randomUUID().slice(0, 8);
const MELDING = `M-0082-${run}`;
const [PERSOON, KANDIDAAT] = [randomUUID(), randomUUID()];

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
      const herkomst = randomUUID();
      await trx.insertInto('herkomst').values({ id: herkomst, soort: 'invoer' }).execute();
      await trx
        .insertInto('persoon')
        .values([PERSOON, KANDIDAAT].map((id) => ({ id, achternaam: `Proef-${run}`, gegevens_herkomst: herkomst })))
        .execute();
      await trx.insertInto('melding').values({ id: MELDING, meldingsdatum: '2027-02-08', team: 'standaard' }).execute();
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

/** De fout van een opdracht, binnen een savepoint; leeg als het lukt. */
async function foutVan(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const fout = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return fout;
}

/** Een nieuwe taak van deze soort bij de melding; geeft het ID. */
async function taak(trx: Transaction<Schema>, soort: 'overdracht' | 'mogelijke dubbele persoon'): Promise<string> {
  const personen = soort === 'overdracht' ? {} : { persoon: PERSOON, kandidaat: KANDIDAAT };
  const { id } = await trx
    .insertInto('taak')
    .values({ soort, melding: MELDING, ...personen })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

const handelAf = (trx: Transaction<Schema>, id: string, reden: string | null) => () =>
  trx
    .insertInto('taakafhandeling')
    .values({ taak: id, afgehandeld_door: 'fatima-0082', tijdstip: '2027-02-09T09:00:00Z', reden })
    .execute();

describe('migratie 0082: geen dubbele persoon', () => {
  it('bij een mogelijke dubbele alleen een reden uit de lijst; een andere soort verandert niet', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const trigger = 'taakafhandeling_dubbele: een reden uit de vaste lijst';
      const dubbele = await taak(trx, 'mogelijke dubbele persoon');
      expect(await foutVan(trx, handelAf(trx, dubbele, null))).toContain(trigger);
      expect(await foutVan(trx, handelAf(trx, dubbele, 'Synthetisch: een ander'))).toContain(trigger);
      expect(await foutVan(trx, handelAf(trx, dubbele, 'identiteit vastgesteld'))).toBe('');
      expect(await foutVan(trx, handelAf(trx, dubbele, 'gegevens verschillen'))).toBe('');
      expect(await foutVan(trx, handelAf(trx, await taak(trx, 'overdracht'), null))).toBe('');
    });
  });

  it('terug en weer vooruit, twee keer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const dubbele = await taak(trx, 'mogelijke dubbele persoon');
      await m0082.down(trx);
      await m0082.down(trx);
      expect(await foutVan(trx, handelAf(trx, dubbele, null))).toBe('');
      await m0082.up(trx);
      await m0082.up(trx);
      expect(await foutVan(trx, handelAf(trx, dubbele, null))).not.toBe('');
    });
  });
});
