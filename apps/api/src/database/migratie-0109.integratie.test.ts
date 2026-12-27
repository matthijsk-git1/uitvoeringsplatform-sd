import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { maakInkomenLeeg, zetBetaalopdrachtKlaar, zetBijstandsaanvraagKlaar } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0109 from './migraties/0109-inkomensdossier-sluiten.js';
import * as m0110 from './migraties/0110-bewaartermijn-inkomen.js';
import * as m0112 from './migraties/0112-betaling-buiten-het-systeem.js';
import type { Schema } from './schema.js';

// Migratie 0109 (R-071 van inkomen; ADR-0047; V-I15): een dossier sluiten, en wanneer het vanzelf weer open is. Als beheerrol in een transactie die altijd teruggaat
// (LES-0011). Synthetische ID's.
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const metAanvraag = async (
  werk: (trx: Transaction<Schema>, aanvraag: string, team: string) => Promise<void>,
  eerst?: typeof maakInkomenLeeg,
) =>
  expect(
    db.transaction().execute(async (trx) => {
      await eerst?.(trx);
      const { aanvraag, team } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      await werk(trx, aanvraag, team);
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

/** Na de drie feiten van de aanvraag, tenzij de test iets anders zegt. */
const sluit = (trx: Transaction<Schema>, aanvraag: string, volgnummer = 1, anders: object = {}) =>
  trx
    .insertInto('inkomenssluiting')
    .values({
      aanvraag,
      volgnummer,
      feit: 3,
      betaling: null,
      actor: 'u-ivo',
      tijdstip: `2027-03-2${volgnummer}T10:00:00Z`,
      ...anders,
    })
    .execute();
const geslotenOp = async (trx: Transaction<Schema>, aanvraag: string) =>
  (
    await trx.selectFrom('gesloten_inkomensdossier').select('gesloten_op').where('aanvraag', '=', aanvraag).execute()
  ).map((d) => d.gesloten_op.toISOString().slice(0, 10));
const legVast = (trx: Transaction<Schema>, aanvraag: string) =>
  sql`insert into inkomensfeit (aanvraag, volgnummer, soort, bedrag, geldt_vanaf, bekend_op, herkomst, vastgelegd_door, vastgelegd_op)
    values (${aanvraag}, 4, 'inkomen', 1, '2027-04-01', '2027-04-19', 'medewerker', 'u-ivo', '2027-04-19T10:00:00Z')`.execute(
    trx,
  );
const antwoord = (trx: Transaction<Schema>, kenmerk: string, volgnummer: number, soort: string) =>
  trx
    .insertInto('betaalantwoord')
    .values({ kenmerk, volgnummer, poging: null, soort, reden: null, ontvangen_op: '2027-03-20T10:00:00Z' })
    .execute();

describe('migratie 0109: een dossier sluiten', () => {
  it('een sluiting hoort bij een feit dat er is, en heeft een eigen nummer', async () => {
    await metAanvraag(async (trx, aanvraag) => {
      expect(await fout(trx, () => sluit(trx, aanvraag, 1, { feit: 9 }))).toContain('inkomenssluiting_na_feit');
      expect(await fout(trx, () => sluit(trx, aanvraag, 0))).toContain('volgnummer_geldig');
      await sluit(trx, aanvraag);
      expect(await fout(trx, () => sluit(trx, aanvraag))).toContain('inkomenssluiting_pkey');
    });
  });

  it('een nieuw feit opent het vanzelf; de laatste sluiting telt', async () => {
    await metAanvraag(async (trx, aanvraag) => {
      expect(await geslotenOp(trx, aanvraag)).toEqual([]);
      await sluit(trx, aanvraag);
      expect(await geslotenOp(trx, aanvraag)).toEqual(['2027-03-21']);
      await legVast(trx, aanvraag);
      expect(await geslotenOp(trx, aanvraag)).toEqual([]);
      await sluit(trx, aanvraag, 2, { feit: 4 });
      expect(await geslotenOp(trx, aanvraag)).toEqual(['2027-03-22']);
    });
  });

  it('een betaling die er niet bij hoorde, niet is uitgevoerd of terugkomt, houdt het open', async () => {
    await metAanvraag(async (trx, aanvraag) => {
      const kenmerk = await zetBetaalopdrachtKlaar(trx, aanvraag);
      await sluit(trx, aanvraag);
      expect(await geslotenOp(trx, aanvraag)).toEqual([]);
      await sluit(trx, aanvraag, 2, { betaling: kenmerk });
      expect(await geslotenOp(trx, aanvraag)).toEqual([]);
      await antwoord(trx, kenmerk, 1, 'uitgevoerd');
      expect(await geslotenOp(trx, aanvraag)).toEqual(['2027-03-22']);
      await antwoord(trx, kenmerk, 2, 'teruggeboekt');
      expect(await geslotenOp(trx, aanvraag)).toEqual([]);
    });
  });

  it('bij een gesloten dossier ligt geen werk meer, tot het weer open is', async () => {
    await metAanvraag(async (trx, aanvraag, team) => {
      const toewijzing = { aanvraag, nummer: 1, consulent: 'u-ivo', reden: null, toelichting: null };
      await trx
        .insertInto('inkomenstoewijzing')
        .values({ ...toewijzing, actor: 'u-tessa', tijdstip: '2027-02-09T09:00:00Z' })
        .execute();
      const werk = async () =>
        (await trx.selectFrom('inkomen_open_werk').select('consulent').where('team', '=', team).execute()).length;
      expect(await werk()).toBe(1);
      await sluit(trx, aanvraag);
      expect(await werk()).toBe(0);
      await legVast(trx, aanvraag);
      expect(await werk()).toBe(1);
    });
  });

  it('up mag twee keer; down weigert zolang er een sluiting is, en daarna telt elk dossier weer als werk', async () => {
    await metAanvraag(async (trx, aanvraag) => {
      await m0109.up(trx);
      await sluit(trx, aanvraag);
      await m0112.down(trx);
      await m0110.down(trx);
      expect(await fout(trx, () => m0109.down(trx))).toContain('de tabel gaat niet weg');
      await trx.deleteFrom('inkomenssluiting').execute();
      await m0109.down(trx);
      await m0109.down(trx);
      expect((await sql`select to_regclass('inkomenssluiting') as over`.execute(trx)).rows).toEqual([{ over: null }]);
      await m0109.up(trx);
      await sluit(trx, aanvraag);
      expect(await geslotenOp(trx, aanvraag)).toHaveLength(1);
    }, maakInkomenLeeg);
  });
});
