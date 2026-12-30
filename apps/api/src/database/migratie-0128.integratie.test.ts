import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0128 from './migraties/0128-gebruik-tellen.js';
import type { Schema } from './schema.js';

// Migratie 0128 (R-087, ADR-0054): tellers zonder persoon, zaak of tijdstip. Als beheerrol in een transactie die altijd teruggaat (LES-0011). Synthetisch.
const ROLLEN = ['app', 'inkomen', 'teambeheer', 'ketenverzender', 'vernietiger', 'kennisgever', 'betaler'];
const TELLER = { week: '2026-12-28', soort: 'begonnen', onderwerp: 'proefformulier', bij: '', aantal: 1 };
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

async function fout(trx: Transaction<Schema>, stap: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const uitkomst = await stap().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return uitkomst;
}

const voegToe = (trx: Transaction<Schema>, deel: Partial<typeof TELLER> = {}) =>
  trx
    .insertInto('gebruiksteller')
    .values({ ...TELLER, ...deel })
    .execute();

describe('migratie 0128: tellen welke schermen gebruikt worden', () => {
  it('er is geen kolom voor wie, welke zaak of hoe laat', async () => {
    const { rows } = await sql<{ kolom: string }>`
      select attname || ' ' || format_type(atttypid, atttypmod) as kolom from pg_attribute
      where attrelid = 'gebruiksteller'::regclass and attnum > 0 and not attisdropped order by attnum`.execute(db);
    expect(rows.map((r) => r.kolom)).toEqual([
      'week date',
      'soort text',
      'onderwerp text',
      'bij text',
      'aantal integer',
    ]);
  });

  it('de toepassing telt op en ruimt op, het beheer leest en ruimt op, en niemand anders komt erbij', async () => {
    const tabel = await sql<{ recht: string }>`
      select r || ' ' || p collate "C" as recht from unnest(${sql.val(ROLLEN)}::text[]) r,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where has_table_privilege(r || '_vlietdorp', 'gebruiksteller', p) order by 1`.execute(db);
    expect(tabel.rows.map((r) => r.recht)).toEqual([
      'app DELETE',
      'app INSERT',
      'app SELECT',
      'teambeheer DELETE',
      'teambeheer SELECT',
    ]);
    const kolommen = await sql<{ recht: string }>`
      select r || ' ' || a.attname collate "C" as recht from unnest(${sql.val(ROLLEN)}::text[]) r, pg_attribute a
      where a.attnum > 0 and not a.attisdropped
        and (a.attrelid = 'gebruiksteller'::regclass
          or (a.attrelid = 'gemeente_instelling'::regclass and a.attname = 'gebruik_tellen'))
        and has_column_privilege(r || '_vlietdorp', a.attrelid, a.attnum, 'UPDATE') order by 1`.execute(db);
    expect(kolommen.rows.map((r) => r.recht)).toEqual(['app aantal', 'teambeheer gebruik_tellen']);
  });

  it('een teller hoort bij een hele week, met een bekende soort', async () => {
    await inTransactie(async (trx) => {
      expect(await fout(trx, () => voegToe(trx))).toBe('');
      expect(await fout(trx, () => voegToe(trx, { week: '2026-12-30' }))).toContain('week_is_een_maandag');
      expect(await fout(trx, () => voegToe(trx, { soort: 'bekeken' }))).toContain('soort_geldig');
      expect(await fout(trx, () => voegToe(trx, { bij: 'motivering' }))).toContain('bij_geldig');
      expect(await fout(trx, () => voegToe(trx, { soort: 'gestopt' }))).toContain('bij_geldig');
      expect(await fout(trx, () => voegToe(trx, { aantal: 0 }))).toContain('aantal_geldig');
    });
  });

  it('standaard uit; op en terug mogen twee keer, en nog eens op laat de tellers staan', async () => {
    await inTransactie(async (trx) => {
      await m0128.down(trx);
      await m0128.down(trx);
      await m0128.up(trx);
      await voegToe(trx);
      await m0128.up(trx);
      expect(await trx.selectFrom('gebruiksteller').selectAll().execute()).toEqual([TELLER]);
      const instelling = await trx.selectFrom('gemeente_instelling').select('gebruik_tellen').execute();
      expect(instelling.map((i) => i.gebruik_tellen)).not.toContain(true);
    });
  });
});
