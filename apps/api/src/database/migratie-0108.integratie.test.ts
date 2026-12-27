import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  BESLOTEN_OP,
  maakInkomenLeeg,
  zetBijstandsaanvraagKlaar,
  zetInkomensbesluit,
  zetToekenningBekend,
} from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0108 from './migraties/0108-tweede-besluit-inkomen.js';
import type { Schema } from './schema.js';

// Migratie 0108 (R-068 en R-070 van inkomen; ADR-0047; V-I8, V-I18): na een toekenning komt een besluit over terugvorderen naast het eerste.
// Als beheerrol in een transactie die altijd teruggaat (LES-0011). Synthetische ID's.
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}
const NU = '2027-05-10T10:00:00Z';

const metAanvraag = async (
  werk: (trx: Transaction<Schema>, aanvraag: string) => Promise<void>,
  eerst?: typeof maakInkomenLeeg,
) =>
  expect(
    db.transaction().execute(async (trx) => {
      await eerst?.(trx);
      await werk(trx, (await zetBijstandsaanvraagKlaar(trx, randomUUID())).aanvraag);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);

/** De fout van een opdracht, binnen een savepoint; leeg als het lukt. */
async function fout(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const uitkomst = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return uitkomst;
}

const TERUGVORDERING = { soort: 'terugvordering', bedrag: 10_000, hoogstens: 22_800 };
const AFZIEN = { soort: 'afzien van terugvordering', bedrag: null, hoogstens: 22_800 };

const schrijf = (trx: Transaction<Schema>, aanvraag: string, anders: object = {}) =>
  trx
    .insertInto('inkomensbesluitconcept')
    .values({
      aanvraag,
      volgnummer: 2,
      versie: 1,
      ...TERUGVORDERING,
      grond: null,
      beoordeling: null,
      berekening: 1,
      feit: 3,
      weigert_om_drempel: null,
      afwijking_reden: null,
      motivering: 'Synthetisch',
      actor: 'u-ivo',
      tijdstip: NU,
      ...anders,
    })
    .execute();
const biedAan = (trx: Transaction<Schema>, aanvraag: string, volgnummer = 2) =>
  trx
    .insertInto('inkomensaanbieding')
    .values({
      aanvraag,
      volgnummer,
      versie: 1,
      functie: 'Synthetisch',
      mandaatbesluit: 'Synthetisch',
      actor: 'u-ivo',
      tijdstip: NU,
    })
    .execute();
const stelVast = (trx: Transaction<Schema>, aanvraag: string, anders: object = {}) =>
  trx
    .insertInto('inkomensbesluit')
    .values({
      aanvraag,
      volgnummer: 2,
      vorig: 1,
      versie: 1,
      soort: 'terugvordering',
      bedrag: 10_000,
      // Een nummer dat de reeks niet geeft.
      kenmerk: `B-1999-${String(Math.trunc(Math.random() * 1e12)).padStart(12, '0')}`,
      dagtekening: '2027-05-10',
      tekst: '{}',
      vastgesteld_door: 'u-ines',
      vastgesteld_op: NU,
      programmaversie: 'proef',
      rol: 'inkomensbesluitvormer',
      ...anders,
    })
    .execute();

describe('migratie 0108: een besluit na de toekenning', () => {
  it('terugvorderen is hoogstens wat er terug te vorderen is, en afzien heeft geen bedrag', async () => {
    await metAanvraag(async (trx, aanvraag) => {
      await zetToekenningBekend(trx, aanvraag);
      const mis = (anders: object) => fout(trx, () => schrijf(trx, aanvraag, anders));
      expect(await mis({})).toBe('');
      expect(await mis({ bedrag: 22_800 })).toBe('');
      expect(await mis(AFZIEN)).toBe('');
      for (const anders of [
        { bedrag: 22_801 },
        { bedrag: 0 },
        { bedrag: null },
        { hoogstens: null },
        { ...AFZIEN, bedrag: 1 },
      ]) {
        expect(await mis(anders)).toContain('inkomensbesluitconcept_soort_geldig');
      }
      for (const anders of [
        { volgnummer: 1, versie: 2 },
        { ...AFZIEN, hoogstens: 0 },
        { ...AFZIEN, hoogstens: null },
        { berekening: null },
        { beoordeling: 1 },
        { grond: 'kosten' },
        { stukken: ['bewijs van inkomen'] },
        { afwijking_reden: 'Synthetisch' },
      ]) {
        expect(await mis(anders)).toContain('inkomensbesluitconcept_vervolg');
      }
    });
  });

  it('een toekenning of afwijzing is altijd het eerste besluit, zonder hoogstens', async () => {
    await metAanvraag(async (trx, aanvraag) => {
      await zetToekenningBekend(trx, aanvraag);
      const eerste = { soort: 'toekenning', bedrag: 100, hoogstens: null, beoordeling: 1 };
      expect(await fout(trx, () => schrijf(trx, aanvraag, { ...eerste, volgnummer: 1, versie: 2 }))).toBe('');
      expect(await fout(trx, () => schrijf(trx, aanvraag, eerste))).toContain('inkomensbesluitconcept_vervolg');
      expect(
        await fout(trx, () => schrijf(trx, aanvraag, { ...eerste, volgnummer: 1, versie: 2, hoogstens: 100 })),
      ).toContain('inkomensbesluitconcept_vervolg');
    });
  });

  it('V-I18: het tweede besluit volgt op het eerste, één keer, en is wat er is aangeboden', async () => {
    await metAanvraag(async (trx, aanvraag) => {
      await zetToekenningBekend(trx, aanvraag);
      await schrijf(trx, aanvraag);
      await biedAan(trx, aanvraag);
      const mis = (anders: object) => fout(trx, () => stelVast(trx, aanvraag, anders));
      expect(await mis({ bedrag: 10_001 })).not.toBe('');
      expect(await mis({ soort: 'afzien van terugvordering', bedrag: null })).not.toBe('');
      expect(await mis({ vastgesteld_door: 'u-ivo' })).not.toBe('');
      expect(await mis({ vorig: null })).not.toBe('');
      await stelVast(trx, aanvraag);
      expect(await mis({})).toContain('inkomensbesluit_pkey');
    });
  });

  it('niet zolang het eerste besluit nog op de post moet', async () => {
    await metAanvraag(async (trx, aanvraag) => {
      await zetToekenningBekend(trx, aanvraag, { bekend: false });
      await schrijf(trx, aanvraag);
      await biedAan(trx, aanvraag);
      expect(await fout(trx, () => stelVast(trx, aanvraag))).toContain('als het vorige besluit is bekendgemaakt');
    });
  });

  it('niet na een afwijzing', async () => {
    await metAanvraag(async (trx, aanvraag) => {
      await zetInkomensbesluit(trx, aanvraag);
      await trx
        .insertInto('inkomensbekendmaking')
        .values({
          aanvraag,
          volgnummer: 1,
          kanaal: 'post',
          bekendgemaakt_op: '2027-02-22',
          bezwaar_tot: '2027-04-05',
          actor: 'u-ivo',
          tijdstip: BESLOTEN_OP,
        })
        .execute();
      await schrijf(trx, aanvraag);
      await biedAan(trx, aanvraag);
      expect(await fout(trx, () => stelVast(trx, aanvraag))).toContain('komt pas na een toekenning');
    });
  });

  it('up mag twee keer; down weigert zodra er iets is voorbereid, en zet anders de vorige grens terug', async () => {
    await metAanvraag(async (trx, aanvraag) => {
      await zetToekenningBekend(trx, aanvraag);
      await sql`savepoint leeg`.execute(trx);
      await schrijf(trx, aanvraag);
      await m0108.up(trx);
      expect(await fout(trx, () => m0108.down(trx))).toContain('dat gaat niet weg');
      await sql`rollback to savepoint leeg`.execute(trx);
      await m0108.down(trx);
      await m0108.down(trx);
      expect(await fout(trx, () => schrijf(trx, aanvraag, { hoogstens: undefined }))).toContain(
        'inkomensbesluitconcept_',
      );
      await m0108.up(trx);
      await schrijf(trx, aanvraag);
    }, maakInkomenLeeg);
  });
});
