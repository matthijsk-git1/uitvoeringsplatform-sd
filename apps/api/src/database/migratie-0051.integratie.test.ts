import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase, maakJeugdLeeg } from '../testhulp/jeugd.testhulp.js';
import * as m0051 from './migraties/0051-gezag-in-onderzoek.js';
import type { Schema } from './schema.js';

// Migratie 0051 (R-039 in docs/context/jeugd/regels.md, V-J25; ADR-0043): gezag in onderzoek kan nooit `bevoegd` geven, en up
// en down zijn herhaalbaar (LES-0014). Als beheerrol in een transactie die altijd teruggaat (LES-0011).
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
      await maakJeugdLeeg(trx);
      await trx.insertInto('herkomst').values({ id: 'H-0051', soort: 'invoer' }).execute();
      for (const id of ['P-0051-ouder', 'P-0051-kind']) {
        await trx.insertInto('persoon').values({ id, gegevens_herkomst: 'H-0051' }).execute();
      }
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

const vaststelling = (trx: Transaction<Schema>, antwoord: string, uitkomst: string, in_onderzoek?: boolean) =>
  trx
    .insertInto('jeugdbevoegdheid')
    .values({
      id: 'JV-0051',
      ouder: 'P-0051-ouder',
      jeugdige: 'P-0051-kind',
      aanvraag: null,
      handeling: 'raadplegen',
      bron: 'nagebootste gezagsbron',
      antwoord,
      uitkomst,
      tijdstip: '2027-03-01T10:00:00Z',
      ...(in_onderzoek !== undefined && { in_onderzoek }),
    })
    .execute();

describe('migratie 0051: gezag in onderzoek', () => {
  it('in onderzoek is nooit bevoegd, en een bron die zweeg zei niets over een onderzoek', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const fout = (...v: [string, string, boolean?]) => foutVan(trx, () => vaststelling(trx, ...v));
      expect(await fout('eenhoofdig ouderlijk gezag', 'bevoegd', true)).toMatch(/onderzoek_is_dicht/);
      expect(await fout('bron niet bereikbaar', 'bron niet bereikbaar', true)).toMatch(/onderzoek_is_dicht/);
      expect(await fout('eenhoofdig ouderlijk gezag', 'niet bevoegd', true)).toBe('');
      expect(await fout('eenhoofdig ouderlijk gezag', 'niet ondersteund', true)).toBe('');
      expect(await fout('eenhoofdig ouderlijk gezag', 'bevoegd')).toBe('');
    });
  });

  it('up mag twee keer; down weigert zolang er een vaststelling met een onderzoek is, en mag daarna twee keer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0051.up(trx);
      await vaststelling(trx, 'voogdij', 'niet bevoegd', true);
      expect(await foutVan(trx, () => m0051.down(trx))).toContain('de kolom gaat niet weg');
      await sql`truncate jeugdbevoegdheid`.execute(trx);
      await m0051.down(trx);
      await m0051.down(trx);
      await m0051.up(trx);
      await vaststelling(trx, 'eenhoofdig ouderlijk gezag', 'bevoegd', false);
    });
  });
});
