import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { maakInkomenLeeg, zetBijstandsaanvraagKlaar } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0107 from './migraties/0107-inkomen-na-het-besluit.js';
import type { Schema } from './schema.js';

// Migratie 0107 (R-070 van inkomen; ADR-0047; V-I8, V-I26): wat er na een toekenning over de eigen bijdrage bekend wordt, en wat een mens ermee deed.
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

const TERUGGAVE = { soort: 'teruggave', bedrag: 22_800, betaald_door: 'Raad', stuk: 'Synthetische brief' };
const INGETROKKEN = { soort: 'toevoeging ingetrokken', intrekkingsreden: 'eigen bijdrage niet betaald' };
/** Feit 4, na de drie van de aanvraag. */
const legVast = (trx: Transaction<Schema>, aanvraag: string, waarde: { soort: string }, anders: object = {}) =>
  trx
    .insertInto('inkomensfeit')
    .values({
      aanvraag,
      volgnummer: 4,
      bedrag: null,
      getoonde_grens: null,
      leefvorm: null,
      geldt_vanaf: '2027-05-03',
      bekend_op: '2027-05-10',
      vervangt: null,
      herkomst: 'medewerker',
      vastgelegd_door: 'u-ivo',
      vastgelegd_op: NU,
      ...waarde,
      ...anders,
    })
    .execute();
const handelAf = (trx: Transaction<Schema>, aanvraag: string, feit = 4, toelichting = 'Synthetisch') =>
  trx.insertInto('inkomensafhandeling').values({ aanvraag, feit, toelichting, actor: 'u-ivo', tijdstip: NU }).execute();

describe('migratie 0107: na de toekenning', () => {
  it('een teruggave heeft een bedrag, wie betaalde en een stuk; naar nul alleen als correctie', async () => {
    await metAanvraag(async (trx, aanvraag) => {
      const mis = async (anders: object) => fout(trx, () => legVast(trx, aanvraag, TERUGGAVE, anders));
      expect(await mis({})).toBe('');
      expect(await mis({ betaald_door: 'advocaat' })).toBe('');
      for (const anders of [
        { bedrag: 0 },
        { bedrag: null },
        { betaald_door: null },
        { betaald_door: 'iemand' },
        { stuk: null },
        { stuk: ' ' },
        { stuk: 'x'.repeat(501) },
        { herkomst: 'inwoner' },
        { leefvorm: 'alleen' },
        { intrekkingsreden: 'onjuiste gegevens' },
      ]) {
        expect(await mis(anders)).toContain('inkomensfeit_waarde_geldig');
      }
      await legVast(trx, aanvraag, TERUGGAVE);
      expect(await mis({ volgnummer: 5, bedrag: 0, vervangt: 4 })).toBe('');
    });
  });

  it('een ingetrokken toevoeging heeft een reden uit de lijst, en geen bedrag', async () => {
    await metAanvraag(async (trx, aanvraag) => {
      const mis = async (anders: object) => fout(trx, () => legVast(trx, aanvraag, INGETROKKEN, anders));
      expect(await mis({})).toBe('');
      for (const anders of [
        { intrekkingsreden: null },
        { intrekkingsreden: 'zomaar' },
        { bedrag: 1 },
        { stuk: 'Brief' },
        { betaald_door: 'Raad' },
        { herkomst: 'inwoner' },
      ]) {
        expect(await mis(anders)).toContain('inkomensfeit_waarde_geldig');
      }
    });
  });

  it('een ander feit krijgt niets van de nieuwe kolommen', async () => {
    await metAanvraag(async (trx, aanvraag) => {
      const bijdrage = { soort: 'eigen bijdrage', bedrag: 19_600 };
      expect(await fout(trx, () => legVast(trx, aanvraag, bijdrage))).toBe('');
      for (const anders of [{ stuk: 'Brief' }, { betaald_door: 'Raad' }, { intrekkingsreden: 'onjuiste gegevens' }]) {
        expect(await fout(trx, () => legVast(trx, aanvraag, bijdrage, anders))).toContain('inkomensfeit_waarde_geldig');
      }
    });
  });

  it('afhandelen: één keer per feit van deze aanvraag, met een toelichting', async () => {
    await metAanvraag(async (trx, aanvraag) => {
      await legVast(trx, aanvraag, INGETROKKEN);
      expect(await fout(trx, () => handelAf(trx, aanvraag, 9))).toContain('inkomensafhandeling_van_feit');
      for (const tekst of [' ', 'x'.repeat(2_001)]) {
        expect(await fout(trx, () => handelAf(trx, aanvraag, 4, tekst))).toContain('toelichting_geldig');
      }
      await handelAf(trx, aanvraag);
      expect(await fout(trx, () => handelAf(trx, aanvraag))).toContain('inkomensafhandeling_pkey');
    });
  });

  it('up mag twee keer; down weigert zodra er iets is vastgelegd, en zet anders de vorige grens terug', async () => {
    await metAanvraag(async (trx, aanvraag) => {
      await sql`savepoint leeg`.execute(trx);
      await legVast(trx, aanvraag, TERUGGAVE);
      await m0107.up(trx);
      expect(await fout(trx, () => m0107.down(trx))).toContain('dat gaat niet weg');
      await sql`rollback to savepoint leeg`.execute(trx);
      await handelAf(trx, aanvraag, 3);
      expect(await fout(trx, () => m0107.down(trx))).toContain('de tabel gaat niet weg');
      await sql`rollback to savepoint leeg`.execute(trx);
      await m0107.down(trx);
      await m0107.down(trx);
      expect(await fout(trx, () => legVast(trx, aanvraag, { soort: 'teruggave' }))).toContain('waarde_geldig');
      expect(await fout(trx, () => legVast(trx, aanvraag, { soort: 'inkomen' }, { bedrag: 1 }))).toBe('');
      await m0107.up(trx);
      await legVast(trx, aanvraag, TERUGGAVE);
    }, maakInkomenLeeg);
  });
});
