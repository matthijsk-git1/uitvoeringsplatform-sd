import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { maakInkomenLeeg, zetBetaalopdrachtKlaar, zetBijstandsaanvraagKlaar } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0106 from './migraties/0106-gevonden-betaling.js';
import type { Schema } from './schema.js';

// Migratie 0106 (R-069 van inkomen; ADR-0049, "Na een herstel"; V-I21): de hele database was weg, en het betaalproces leest uit het financiële systeem wat er na de
// back-up is betaald. Als beheerrol in een transactie die altijd teruggaat (LES-0011), zonder andere aanvragen. Synthetische gegevens.
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const BACK_UP = '2027-02-26T23:00:00Z';
const ONTVANGEN = '2027-03-01T10:00:00Z';
const NU = '2027-03-04T10:00:00Z';
const DOOR = { actor: 'u-udo', rol: 'uitkeringsadministrateur', tijdstip: NU };
const [X, Y] = ['e'.repeat(32), 'f'.repeat(32)];

const metAanvraag = async (werk: (trx: Transaction<Schema>, aanvraag: string) => Promise<void>) =>
  expect(
    db.transaction().execute(async (trx) => {
      await maakInkomenLeeg(trx);
      const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      await werk(trx, aanvraag);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);

async function fout(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const uitkomst = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return uitkomst;
}

const stop = (trx: Transaction<Schema>, id = 'BS-1', journaal_bekend = false) =>
  trx
    .insertInto('betaalstop')
    .values({ id, journaal_bekend, sinds: BACK_UP, begonnen_op: NU, actor: 'beheer' })
    .execute();
const lijst = (trx: Transaction<Schema>, bij = 'BS-1') =>
  trx.insertInto('betaallijst').values({ stop: bij, tijdstip: NU }).execute();
const gevonden = (trx: Transaction<Schema>, kenmerk = X, standen = ['aangenomen', 'uitgevoerd'], anders: object = {}) =>
  trx
    .insertInto('gevonden_betaling')
    .values({
      kenmerk,
      stop: 'BS-1',
      naam: 'Nora Synthetisch',
      rekeningnummer: 'NL91ABNA0417164300',
      bedrag: 19_600,
      ontvangen_op: ONTVANGEN,
      standen,
      reden: null,
      ...anders,
    })
    .execute();
const uitkomst = (trx: Transaction<Schema>, aanvraag: string | null, kenmerk = X, anders: object = {}) =>
  trx
    .insertInto('gevonden_betaling_uitkomst')
    .values({ kenmerk, aanvraag, ...DOOR, ...anders })
    .execute();
const hervat = (trx: Transaction<Schema>, bij = 'BS-1') =>
  trx
    .insertInto('betaalhervatting')
    .values({ stop: bij, ...DOOR })
    .execute();
const vergeleken = (trx: Transaction<Schema>, kenmerk: string) =>
  trx
    .insertInto('betaalvergelijking')
    .values({ stop: 'BS-1', kenmerk, uitkomst: 'niet bekend', tijdstip: NU })
    .execute();
const antwoord = (
  trx: Transaction<Schema>,
  kenmerk: string,
  volgnummer: number,
  soort: string,
  reden: string | null = null,
) =>
  trx
    .insertInto('betaalantwoord')
    .values({ kenmerk, volgnummer, soort, poging: null, reden, ontvangen_op: NU })
    .execute();
async function alsBetaler<T>(trx: Transaction<Schema>, werk: () => Promise<T>): Promise<T> {
  await sql`set local role betaler_vlietdorp`.execute(trx);
  const uit = await werk();
  await sql`reset role`.execute(trx);
  return uit;
}

describe('migratie 0106: de betalingen van na de back-up uit het financiële systeem', () => {
  it('V-I21 het betalen kan pas aan als de lijst is gelezen en elke gevonden betaling een uitkomst heeft', async () => {
    await metAanvraag(async (trx) => {
      await stop(trx);
      expect(await fout(trx, () => hervat(trx))).toContain('zijn niet bekend');
      await alsBetaler(trx, async () => {
        const teLezen = await trx.selectFrom('betaallijst_te_lezen').selectAll().execute();
        expect(teLezen).toEqual([{ stop: 'BS-1', sinds: new Date(BACK_UP) }]);
        await lijst(trx);
        await gevonden(trx);
        expect(await trx.selectFrom('betaallijst_te_lezen').selectAll().execute()).toEqual([]);
        expect(await trx.selectFrom('bekend_betaalkenmerk').selectAll().execute()).toEqual([{ kenmerk: X }]);
      });
      expect(await fout(trx, () => hervat(trx))).toContain('nog niet elke gevonden betaling');
      await uitkomst(trx, null);
      await hervat(trx);
    });
  });

  it('kende de database de back-up wel, dan is er geen lijst nodig', async () => {
    await metAanvraag(async (trx) => {
      await stop(trx, 'BS-1', true);
      expect(await trx.selectFrom('betaallijst_te_lezen').selectAll().execute()).toEqual([]);
      await hervat(trx);
    });
  });

  it('bij een aanvraag zonder besluit komt de betaling in het journaal, met alle standen, en is ze nagegaan', async () => {
    await metAanvraag(async (trx, aanvraag) => {
      await stop(trx);
      await lijst(trx);
      await gevonden(trx, X, ['aangenomen', 'geweigerd'], { reden: 'anders' });
      await sql`set local role inkomen_vlietdorp`.execute(trx);
      await uitkomst(trx, aanvraag);
      await sql`reset role`.execute(trx);
      expect(await trx.selectFrom('betaalopdracht').selectAll().execute()).toEqual([
        {
          kenmerk: X,
          aanvraag,
          besluit: 1,
          bedrag: 19_600,
          naam: 'Nora Synthetisch',
          vervangt: null,
          actor: 'betaler',
          klaargezet_op: new Date(ONTVANGEN),
        },
      ]);
      expect(await trx.selectFrom('betaalrekening').select(['volgnummer', 'rekeningnummer']).execute()).toEqual([
        { volgnummer: 1, rekeningnummer: 'NL91ABNA0417164300' },
      ]);
      const antwoorden = trx.selectFrom('betaalantwoord').select(['volgnummer', 'poging', 'soort', 'reden']);
      expect(await antwoorden.orderBy('volgnummer').execute()).toEqual([
        { volgnummer: 1, poging: null, soort: 'aangenomen', reden: null },
        { volgnummer: 2, poging: null, soort: 'geweigerd', reden: 'anders' },
      ]);
      expect(await trx.selectFrom('betaling_bij_besluit').selectAll().execute()).toEqual([
        { kenmerk: X, bij_besluit: false, zonder_besluit: true },
      ]);
      await hervat(trx);
    });
  });

  it('is er intussen opnieuw besloten, dan komt de betaling in plaats van de nieuwe opdracht, ook als die is vrijgegeven', async () => {
    await metAanvraag(async (trx, aanvraag) => {
      const nieuw = await zetBetaalopdrachtKlaar(trx, aanvraag);
      await stop(trx);
      await lijst(trx);
      await gevonden(trx, X, ['aangenomen'], { bedrag: 12_000 });
      expect(await fout(trx, () => uitkomst(trx, aanvraag))).toContain('nog niet vergeleken');
      await vergeleken(trx, nieuw);
      await uitkomst(trx, aanvraag);
      expect(await trx.selectFrom('betaalopdracht').select('vervangt').where('kenmerk', '=', X).execute()).toEqual([
        { vervangt: nieuw },
      ]);
      expect(await fout(trx, () => hervat(trx))).toContain('nog niet elke opdracht');
      await vergeleken(trx, X);
      await hervat(trx);
      // De nieuwe opdracht was vrijgegeven, en gaat toch nooit uit.
      expect(await trx.selectFrom('betaling_om_aan_te_bieden').select('kenmerk').execute()).toEqual([]);
      const poging = { kenmerk: nieuw, nummer: 1, rekening: 1, tijdstip: NU };
      expect(await fout(trx, () => trx.insertInto('betaalpoging').values(poging).execute())).toContain(
        'niets om te betalen',
      );
    });
  });

  it.each([
    [['aangenomen'], null, false],
    [['uitgevoerd'], null, false],
    [['geweigerd'], 'anders', false],
    [['geweigerd'], null, false],
    [['geweigerd'], 'rekeningnummer', true],
    [['uitgevoerd', 'teruggeboekt'], null, true],
  ] as const)('de aanvraag heeft al een opdracht die %j is (%s): erbij kan %s', async (standen, reden, mag) => {
    await metAanvraag(async (trx, aanvraag) => {
      const eerder = await zetBetaalopdrachtKlaar(trx, aanvraag);
      for (const [i, soort] of standen.entries()) await antwoord(trx, eerder, i + 1, soort, reden);
      await stop(trx);
      await vergeleken(trx, eerder);
      await lijst(trx);
      await gevonden(trx);
      expect(await fout(trx, () => uitkomst(trx, aanvraag))).toEqual(
        mag ? '' : expect.stringContaining('heeft al een betaling'),
      );
    });
  });

  it('een aanvraag die er niet is, een tweede uitkomst, een andere rol of een lijst die niet klopt: de database weigert', async () => {
    await metAanvraag(async (trx, aanvraag) => {
      await stop(trx);
      await lijst(trx);
      await gevonden(trx);
      expect(await fout(trx, () => uitkomst(trx, 'IA-weg'))).toContain('deze aanvraag is er niet');
      expect(await fout(trx, () => uitkomst(trx, null, X, { rol: 'inkomensconsulent' }))).toContain('rol_geldig');
      await uitkomst(trx, null);
      expect(await fout(trx, () => uitkomst(trx, aanvraag))).toContain('uitkomst_pkey');
      for (const standen of [[], ['teruggeboekt'], ['geweigerd', 'uitgevoerd'], ['betaald']]) {
        expect(await fout(trx, () => gevonden(trx, Y, standen))).toContain('standen_geldig');
      }
      expect(await fout(trx, () => gevonden(trx, Y, ['uitgevoerd'], { reden: 'anders' }))).toContain('reden_geldig');
      // Zonder koppeling geldt wat altijd gold: een opdracht hoort bij een besluit.
      const los = { kenmerk: Y, aanvraag, besluit: 1, bedrag: 1, naam: 'N', actor: 'u', klaargezet_op: NU };
      expect(await fout(trx, () => trx.insertInto('betaalopdracht').values(los).execute())).toContain(
        'bekendgemaakte toekenning',
      );
    });
  });

  it('waarschuwt bij een betaling zonder aanvraag, tenzij het geld zeker niet bij de inwoner is', async () => {
    await metAanvraag(async (trx, aanvraag) => {
      await stop(trx);
      await lijst(trx);
      await gevonden(trx);
      await gevonden(trx, Y, ['uitgevoerd', 'teruggeboekt']);
      await gevonden(trx, 'd'.repeat(32), ['geweigerd'], { reden: 'rekeningnummer' });
      const zonder = () => trx.selectFrom('betaling_zonder_aanvraag').select('kenmerk').execute();
      expect(await zonder()).toEqual([{ kenmerk: X }]);
      await uitkomst(trx, aanvraag);
      expect(await zonder()).toEqual([]);
    });
  });

  it('up mag twee keer; down weigert zodra er een lijst is, en zet anders de vorige grenzen terug', async () => {
    await metAanvraag(async (trx, aanvraag) => {
      await stop(trx);
      await sql`savepoint zonder`.execute(trx);
      await lijst(trx);
      await m0106.up(trx);
      expect(await fout(trx, () => m0106.down(trx))).toContain('die gaat niet weg');
      await sql`rollback to savepoint zonder`.execute(trx);
      await m0106.down(trx);
      await m0106.down(trx);
      expect(await fout(trx, () => hervat(trx))).toContain('zijn niet bekend');
      await zetBetaalopdrachtKlaar(trx, aanvraag);
      await m0106.up(trx);
      await lijst(trx);
    });
  });
});
