import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0081 from './migraties/0081-eerste-toewijzing-zonder-reden.js';
import type { Schema } from './schema.js';

// Migratie 0081 (R-010; ADR-0027 en ADR-0029, aanvulling 2026-12-25; AUD-067): toewijzen zonder reden zolang er niemand is van wie de melding
// weggaat. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
const run = randomUUID().slice(0, 8);
const MELDING = `M-0081-${run}`;
const [NOORD, OOST] = [`noord-0081-${run}`, `oost-0081-${run}`];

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
      await trx
        .insertInto('team')
        .values([
          { id: NOORD, naam: 'Proef Noord' },
          { id: OOST, naam: 'Proef Oost' },
        ])
        .execute();
      await trx.insertInto('melding').values({ id: MELDING, meldingsdatum: '2027-02-08', team: NOORD }).execute();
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

/** Een rij in de geschiedenis, op het hele uur `uur`. */
const rij = (trx: Transaction<Schema>, uur: number, anders: Record<string, string | null>) => () =>
  trx
    .insertInto('toewijzing')
    .values({
      melding: MELDING,
      soort: 'herverdelen',
      consulent: 'fatima-0081',
      actor: 'tara-0081',
      tijdstip: `2027-02-09T${String(uur).padStart(2, '0')}:00:00Z`,
      ...anders,
    })
    .execute();

/** De trigger kijkt bij wie de melding ligt, niet naar de vorige rij: na een herstel kunnen die verschillen. */
const ligtBij = (trx: Transaction<Schema>, consulent: string | null) =>
  trx.updateTable('melding').set({ toegewezen_aan: consulent }).where('id', '=', MELDING).execute();

describe('migratie 0081: toewijzen zonder reden', () => {
  it('mag als er nog niemand was, en na een overdracht aan een ander team; daarna is de reden verplicht', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const trigger = 'toewijzing_reden: herverdelen vraagt een reden';
      const check = 'toewijzing_hand_compleet';
      expect(await foutVan(trx, rij(trx, 9, {}))).toBe('');
      expect(await foutVan(trx, rij(trx, 9, { toelichting: 'Synthetisch' }))).toContain(check);
      expect(await foutVan(trx, rij(trx, 9, { consulent: null }))).toContain(check);
      expect(await foutVan(trx, rij(trx, 9, { soort: 'overdragen' }))).toContain(check);

      await rij(trx, 9, {})();
      await ligtBij(trx, 'fatima-0081');
      expect(await foutVan(trx, rij(trx, 10, { consulent: 'daan-0081' }))).toContain(trigger);
      expect(await foutVan(trx, rij(trx, 10, { consulent: 'daan-0081', reden: 'afwezig' }))).toBe('');

      const naarOost = { soort: 'ander team', consulent: null, reden: 'te hoge belasting' };
      await rij(trx, 10, { ...naarOost, van_team: NOORD, naar_team: OOST })();
      await ligtBij(trx, null);
      expect(await foutVan(trx, rij(trx, 11, { consulent: 'daan-0081' }))).toBe('');
    });
  });

  it('het beheer leest van een taak ook wanneer ze ontstond, en niet van wie ze gaat', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await sql`set local role teambeheer_vlietdorp`.execute(trx);
      expect(await foutVan(trx, () => sql`select id, aangemaakt from taak limit 1`.execute(trx))).toBe('');
      expect(await foutVan(trx, () => sql`select persoon from taak limit 1`.execute(trx))).toContain(
        'permission denied',
      );
      await sql`reset role`.execute(trx);
    });
  });

  it('terug en weer vooruit, twee keer; niet terug als er iemand zonder reden is toegewezen', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      // De database kan al meldingen kennen die zonder reden zijn toegewezen.
      await sql`delete from toewijzing where soort = 'herverdelen' and reden is null`.execute(trx);
      await m0081.down(trx);
      await m0081.down(trx);
      expect(await foutVan(trx, rij(trx, 9, {}))).toContain('toewijzing_hand_compleet');
      await m0081.up(trx);
      await m0081.up(trx);
      await rij(trx, 9, {})();
      expect(await foutVan(trx, () => m0081.down(trx))).toContain('zijn meldingen toegewezen zonder reden');
    });
  });
});
