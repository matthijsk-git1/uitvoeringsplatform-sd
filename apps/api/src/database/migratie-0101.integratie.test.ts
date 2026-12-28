import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { maakInkomenLeeg, zetBijstandsaanvraagKlaar } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0101 from './migraties/0101-inkomensbesluit-niet-behandelen.js';
import type { Schema } from './schema.js';

// Migratie 0101 (R-063 en R-068 van inkomen; B-007 art. 4:5; ADR-0047): besluiten een aanvraag niet te behandelen. Als beheerrol in een transactie die
// altijd teruggaat (LES-0011). Synthetische ID's.
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const TIJDSTIP = '2027-02-22T10:00:00Z';
const VRAAG = { gevraagd_op: '2027-02-10', uiterlijk: '2027-02-20', actor: 'u-ivo', tijdstip: '2027-02-10T10:00:00Z' };

/** Een aanvraag waarbij om het besluit van de Raad en een bewijs van inkomen is gevraagd, tot en met 20 februari 2027. */
const inTransactie = async (
  werk: (trx: Transaction<Schema>, aanvraag: string) => Promise<void>,
  eerst?: typeof maakInkomenLeeg,
) =>
  expect(
    db.transaction().execute(async (trx) => {
      await eerst?.(trx);
      const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      await trx
        .insertInto('inkomensaanvulling')
        .values({ aanvraag, stukken: ['besluit van de Raad', 'bewijs van inkomen'], ...VRAAG })
        .execute();
      await werk(trx, aanvraag);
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

const versie = (aanvraag: string) => ({ aanvraag, volgnummer: 1, versie: 1, actor: 'u-ivo', tijdstip: TIJDSTIP });

const schrijf = (trx: Transaction<Schema>, aanvraag: string, anders: object = {}) =>
  trx
    .insertInto('inkomensbesluitconcept')
    .values({
      ...versie(aanvraag),
      soort: 'niet behandelen',
      bedrag: null,
      grond: null,
      stukken: ['bewijs van inkomen'],
      beoordeling: null,
      berekening: null,
      feit: 3,
      weigert_om_drempel: null,
      afwijking_reden: null,
      motivering: 'Synthetische motivering',
      ...anders,
    })
    .execute();

const stelVast = (trx: Transaction<Schema>, aanvraag: string, dagtekening: string) =>
  trx
    .insertInto('inkomensbesluit')
    .values({
      aanvraag,
      volgnummer: 1,
      vorig: null,
      versie: 1,
      soort: 'niet behandelen',
      bedrag: null,
      kenmerk: 'B-2027-999001',
      dagtekening,
      tekst: '{"synthetisch": true}',
      vastgesteld_door: 'u-ines',
      vastgesteld_op: TIJDSTIP,
      programmaversie: 'proefversie',
      rol: 'inkomensbesluitvormer',
    })
    .execute();

async function biedAan(trx: Transaction<Schema>, aanvraag: string, anders: object = {}): Promise<void> {
  await schrijf(trx, aanvraag, anders);
  await trx
    .insertInto('inkomensaanbieding')
    .values({ ...versie(aanvraag), functie: 'Synthetisch', mandaatbesluit: 'Synthetisch' })
    .execute();
}

describe('migratie 0101: een aanvraag niet behandelen', () => {
  it('noemt welke stukken er niet zijn, nooit het besluit van de Raad, en heeft geen bedrag of grond', async () => {
    await inTransactie(async (trx, aanvraag) => {
      const poging = (anders: object) => fout(trx, () => schrijf(trx, aanvraag, anders));
      expect(await poging({})).toBe('');
      for (const anders of [
        { stukken: null },
        { stukken: [] },
        { stukken: ['besluit van de Raad'] },
        { stukken: ['bewijs van inkomen', 'besluit van de Raad'] },
        { bedrag: 100 },
        { grond: 'kosten' },
        { weigert_om_drempel: true },
        { afwijking_reden: 'Reden' },
      ]) {
        expect(await poging(anders)).toContain('soort_geldig');
      }
      // Een ander besluit rust altijd op een beoordeling, en noemt geen stukken.
      const afwijzing = { soort: 'afwijzing', grond: 'kosten' };
      expect(await poging({ ...afwijzing, stukken: null })).toContain('niet_behandelen');
      expect(await poging(afwijzing)).toContain('niet_behandelen');
    });
  });

  it('valt na de laatste dag om aan te vullen, en binnen vier weken daarna', async () => {
    await inTransactie(async (trx, aanvraag) => {
      await biedAan(trx, aanvraag);
      const op = (dag: string) => fout(trx, () => stelVast(trx, aanvraag, dag));
      expect(await op('2027-02-20')).toContain('binnen vier weken na de termijn');
      expect(await op('2027-02-21')).toBe('');
      expect(await op('2027-03-20')).toBe('');
      expect(await op('2027-03-21')).toContain('binnen vier weken na de termijn');
    });
  });

  it('kan alleen over stukken waar de gemeente om vroeg', async () => {
    await inTransactie(async (trx, aanvraag) => {
      await biedAan(trx, aanvraag, { stukken: ['nota van de advocaat'] });
      expect(await fout(trx, () => stelVast(trx, aanvraag, '2027-02-22'))).toContain('na een vraag om deze stukken');
    });
  });

  it('up mag twee keer; down weigert zolang iemand dit besluit voorstelde', async () => {
    await inTransactie(async (trx, aanvraag) => {
      await schrijf(trx, aanvraag);
      await m0101.up(trx);
      expect(await fout(trx, () => m0101.down(trx))).toContain('dat gaat niet weg');
      await sql`truncate inkomensbesluitconcept cascade`.execute(trx);
      await m0101.down(trx);
      expect(await fout(trx, () => schrijf(trx, aanvraag, { stukken: undefined }))).not.toBe('');
      await m0101.down(trx);
      await m0101.up(trx);
      await biedAan(trx, aanvraag);
      await stelVast(trx, aanvraag, '2027-02-22');
    }, maakInkomenLeeg);
  });
});
