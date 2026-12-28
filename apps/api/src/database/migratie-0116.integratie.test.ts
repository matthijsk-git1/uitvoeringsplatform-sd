import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { maakInkomenLeeg, zetBijstandsaanvraagKlaar, zetInkomensstuk } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0116 from './migraties/0116-stuk-na-het-besluit.js';
import type { Schema } from './schema.js';

// Migratie 0116 (R-070 en R-071 van inkomen; ADR-0047, aanvulling 2026-12-28; V-I34): een stuk na het besluit. Als beheerrol in een transactie die altijd
// teruggaat (LES-0011). Synthetische ID's.
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const inTransactie = async (
  werk: (trx: Transaction<Schema>, aanvraag: string) => Promise<void>,
  eerst?: typeof maakInkomenLeeg,
) =>
  expect(
    db.transaction().execute(async (trx) => {
      await eerst?.(trx);
      const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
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

const TOEGEVOEGD = '2027-05-10T10:00:00Z';
const handelAf = (trx: Transaction<Schema>, aanvraag: string, document: string, anders: object = {}) =>
  trx
    .insertInto('inkomensstukafhandeling')
    .values({
      aanvraag,
      document,
      toelichting: 'Synthetisch',
      feit: null,
      actor: 'u-ivo',
      tijdstip: '2027-05-11T10:00:00Z',
      ...anders,
    })
    .execute();

describe('migratie 0116: een stuk na het besluit', () => {
  it('een stuk is één keer afgehandeld: met het feit dat het gaf, of met waarom het niets gaf', async () => {
    await inTransactie(async (trx, aanvraag) => {
      const document = await zetInkomensstuk(trx, aanvraag, TOEGEVOEGD, 'bewijs van teruggave');
      for (const [anders, verwacht] of [
        [{ feit: 1 }, 'een_van_beide'],
        [{ toelichting: null }, 'een_van_beide'],
        [{ toelichting: ' ' }, 'toelichting_geldig'],
        [{ toelichting: 'x'.repeat(2_001) }, 'toelichting_geldig'],
        [{ toelichting: null, feit: 99 }, 'van_feit'],
        [{ document: 'ID-9' }, 'van_document'],
      ] as const) {
        expect(await fout(trx, () => handelAf(trx, aanvraag, document, anders))).toContain(
          `inkomensstukafhandeling_${verwacht}`,
        );
      }
      expect(await fout(trx, () => handelAf(trx, aanvraag, document, { toelichting: null, feit: 1 }))).toBe('');
      await handelAf(trx, aanvraag, document);
      expect(await fout(trx, () => handelAf(trx, aanvraag, document))).toContain('inkomensstukafhandeling_pkey');
    });
  });

  it('niet bij de aanvraag van een ander', async () => {
    await inTransactie(async (trx, aanvraag) => {
      const ander = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      const document = await zetInkomensstuk(trx, ander.aanvraag, TOEGEVOEGD);
      expect(await fout(trx, () => handelAf(trx, aanvraag, document))).toContain('van_document');
    });
  });

  it('V-I34, punt 6: een stuk opent het gesloten dossier; de volgende sluiting telt', async () => {
    await inTransactie(async (trx, aanvraag) => {
      const sluit = (volgnummer: number, tijdstip: string) =>
        trx
          .insertInto('inkomenssluiting')
          .values({ aanvraag, volgnummer, feit: 3, betaling: null, actor: 'u-ivo', tijdstip })
          .execute();
      const gesloten = async () =>
        (
          await trx
            .selectFrom('gesloten_inkomensdossier')
            .select('gesloten_op')
            .where('aanvraag', '=', aanvraag)
            .execute()
        ).map((d) => d.gesloten_op.toISOString().slice(0, 10));
      await zetInkomensstuk(trx, aanvraag, '2027-02-10T10:00:00Z');
      await sluit(1, '2027-04-20T10:00:00Z');
      expect(await gesloten()).toEqual(['2027-04-20']);
      await zetInkomensstuk(trx, aanvraag, TOEGEVOEGD);
      expect(await gesloten()).toEqual([]);
      await sluit(2, '2027-05-12T10:00:00Z');
      expect(await gesloten()).toEqual(['2027-05-12']);
    });
  });

  it('de rol van Inkomen leest en voegt toe; niemand wijzigt, alleen de vernietiger verwijdert', async () => {
    const { rows } = await sql<{ recht: string }>`
      select r.rolname || ' ' || p as recht
      from pg_roles r, unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where r.rolname like '%\\_vlietdorp' and not r.rolsuper
        and not pg_has_role(r.oid, (select relowner from pg_class where oid = 'inkomensstukafhandeling'::regclass), 'member')
        and has_table_privilege(r.oid, 'inkomensstukafhandeling'::regclass, p)
      order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual([
      'inkomen_vlietdorp INSERT',
      'inkomen_vlietdorp SELECT',
      'vernietiger_vlietdorp DELETE',
    ]);
  });

  it('up mag twee keer; down weigert zolang er een afhandeling of een bewijs van teruggave is', async () => {
    await inTransactie(async (trx, aanvraag) => {
      await m0116.up(trx);
      await sql`savepoint leeg`.execute(trx);
      await zetInkomensstuk(trx, aanvraag, TOEGEVOEGD, 'bewijs van teruggave');
      expect(await fout(trx, () => m0116.down(trx))).toContain('bewijzen van teruggave');
      await sql`rollback to savepoint leeg`.execute(trx);
      const document = await zetInkomensstuk(trx, aanvraag, TOEGEVOEGD);
      await sql`savepoint stuk`.execute(trx);
      await handelAf(trx, aanvraag, document);
      expect(await fout(trx, () => m0116.down(trx))).toContain('de tabel gaat niet weg');
      await sql`rollback to savepoint stuk`.execute(trx);
      await m0116.down(trx);
      await m0116.down(trx);
      expect(await fout(trx, () => zetInkomensstuk(trx, aanvraag, TOEGEVOEGD, 'bewijs van teruggave'))).toContain(
        'soort_geldig',
      );
      await m0116.up(trx);
      await handelAf(trx, aanvraag, document);
    }, maakInkomenLeeg);
  });
});
