import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0113 from './migraties/0113-vernietigingsoordeel-inkomen.js';
import type { Schema } from './schema.js';

// Migratie 0113 (R-073 van inkomen; ADR-0041 en ADR-0050, aanvulling 2026-12-27; V-I31): het oordeel over een dossier op de vernietigingslijst. Als beheerrol in een
// transactie die altijd teruggaat (LES-0011). Synthetische ID's.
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

const AKKOORD = {
  oordeel: 'akkoord',
  gesloten_op: '2027-03-22T10:00:00Z',
  geen_bezwaar: true,
  reden: null as string | null,
  einddatum: null as string | null,
  actor: 'u-tessa',
  tijdstip: '2037-03-23T22:30:00Z',
};
const UITZONDERING = {
  ...AKKOORD,
  oordeel: 'uitzondering',
  geen_bezwaar: false,
  reden: 'Synthetisch',
  einddatum: '2037-03-25',
};
const leg = (trx: Transaction<Schema>, rij: typeof AKKOORD, aanvraag = `IA-${randomUUID()}`) =>
  trx
    .insertInto('inkomensvernietigingsoordeel')
    .values({ aanvraag, ...rij })
    .execute();

describe('migratie 0113: het oordeel over een dossier op de vernietigingslijst', () => {
  it('een akkoord zegt dat er geen bezwaar loopt; een uitzondering heeft een reden en een einddatum na die dag', async () => {
    await inTransactie(async (trx) => {
      expect(await fout(trx, () => leg(trx, AKKOORD))).toBe('');
      expect(await fout(trx, () => leg(trx, UITZONDERING))).toBe('');
      const zonderBezwaar = 'geen_bezwaar_bij_akkoord';
      expect(await fout(trx, () => leg(trx, { ...AKKOORD, geen_bezwaar: false }))).toContain(zonderBezwaar);
      expect(await fout(trx, () => leg(trx, { ...UITZONDERING, geen_bezwaar: true }))).toContain(zonderBezwaar);
      for (const anders of [
        { ...AKKOORD, reden: 'Synthetisch' },
        { ...AKKOORD, einddatum: '2037-03-25' },
        { ...UITZONDERING, reden: null },
        { ...UITZONDERING, reden: ' ' },
        { ...UITZONDERING, reden: 'x'.repeat(501) },
        { ...UITZONDERING, einddatum: null },
        // In Nederland is het dan al 24 maart half één.
        { ...UITZONDERING, einddatum: '2037-03-24', tijdstip: '2037-03-23T23:30:00Z' },
      ])
        expect(await fout(trx, () => leg(trx, anders))).toContain('reden_en_einddatum');
      expect(await fout(trx, () => leg(trx, { ...AKKOORD, oordeel: 'misschien', geen_bezwaar: false }))).toContain(
        'oordeel_geldig',
      );
      expect(await fout(trx, () => leg(trx, { ...AKKOORD, tijdstip: AKKOORD.gesloten_op }))).toContain('na_sluiten');
    });
  });

  it('alleen de rol van Inkomen leest en voegt toe; niemand wijzigt of verwijdert', async () => {
    await inTransactie(async (trx) => {
      const { rows } = await sql<{ rol: string; recht: string }>`
        select r.rolname as rol, p.recht from pg_roles r
        cross join (values ('select'), ('insert'), ('update'), ('delete')) p(recht)
        where r.rolname like '%\\_vlietdorp' and has_table_privilege(r.rolname, 'inkomensvernietigingsoordeel', p.recht)
        order by p.recht collate "C"`.execute(trx);
      expect(rows).toEqual([
        { rol: 'inkomen_vlietdorp', recht: 'insert' },
        { rol: 'inkomen_vlietdorp', recht: 'select' },
      ]);
    });
  });

  it('up mag twee keer; down weigert zolang er een oordeel is', async () => {
    await inTransactie(async (trx) => {
      await leg(trx, AKKOORD);
      await m0113.up(trx);
      expect(await fout(trx, () => m0113.down(trx))).toContain('de tabel gaat niet weg');
      await trx.deleteFrom('inkomensvernietigingsoordeel').execute();
      await m0113.down(trx);
      await m0113.down(trx);
      const { rows } = await sql`select to_regclass('inkomensvernietigingsoordeel') as over`.execute(trx);
      expect(rows).toEqual([{ over: null }]);
      await m0113.up(trx);
      await leg(trx, UITZONDERING);
    });
  });
});
