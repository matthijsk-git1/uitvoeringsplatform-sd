import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0076 from './migraties/0076-afwezigheid-vastleggen.js';
import type { Schema } from './schema.js';

// Migratie 0076 (R-009; ADR-0027, aanvulling 2026-12-25; AUD-069): een afwezigheid zonder einddatum, en de rechten van de app-rol. Als
// beheerrol in een transactie die altijd teruggaat (LES-0011).
const MEDEWERKER = `fatima-0076-${randomUUID().slice(0, 8)}`;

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
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

/** De fout van een opdracht als deze rol, binnen een savepoint; leeg als het lukt. */
async function foutAls(trx: Transaction<Schema>, rol: string, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- een vaste rolnaam uit deze test, geen invoer
  await sql`set local role ${sql.ref(rol)}`.execute(trx);
  const fout = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  await sql`reset role`.execute(trx);
  return fout;
}

const legVast =
  (trx: Transaction<Schema>, tot_en_met: string | null, anders: object = {}) =>
  () =>
    trx
      .insertInto('afwezigheid')
      .values({ medewerker: MEDEWERKER, van: '2098-01-06', tot_en_met, ...anders })
      .execute();

describe('migratie 0076: afwezigheid vastleggen', () => {
  it('de app-rol legt vast met of zonder einddatum; het einde ligt nooit voor het begin', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await foutAls(trx, 'app_vlietdorp', legVast(trx, null))).toBe('');
      expect(await foutAls(trx, 'app_vlietdorp', legVast(trx, '2098-01-06'))).toBe('');
      expect(await foutAls(trx, 'app_vlietdorp', legVast(trx, '2098-01-05'))).toContain('afwezigheid_periode');
      // Het nummer kiest de database.
      expect(await foutAls(trx, 'app_vlietdorp', legVast(trx, null, { id: 'zelf-gekozen' }))).toContain(
        'permission denied',
      );
    });
  });

  it('de app-rol wijzigt alleen de einddatum, en verwijdert', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await legVast(trx, null)();
      const wijzig = (velden: object) => () =>
        trx.updateTable('afwezigheid').set(velden).where('medewerker', '=', MEDEWERKER).execute();

      expect(await foutAls(trx, 'app_vlietdorp', wijzig({ tot_en_met: '2098-01-10' }))).toBe('');
      expect(await foutAls(trx, 'app_vlietdorp', wijzig({ tot_en_met: null }))).toBe('');
      expect(await foutAls(trx, 'app_vlietdorp', wijzig({ van: '2098-01-02' }))).toContain('permission denied');
      expect(await foutAls(trx, 'app_vlietdorp', wijzig({ medewerker: 'een-ander' }))).toContain('permission denied');
      expect(
        await foutAls(trx, 'app_vlietdorp', () =>
          trx.deleteFrom('afwezigheid').where('medewerker', '=', MEDEWERKER).execute(),
        ),
      ).toBe('');
    });
  });

  it('er is geen kolom voor de reden, en geen andere rol kan erbij', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const kolommen = await sql<{ kolom: string }>`select column_name as kolom from information_schema.columns
        where table_schema = 'public' and table_name = 'afwezigheid' order by ordinal_position`.execute(trx);
      expect(kolommen.rows.map((r) => r.kolom)).toEqual(['id', 'medewerker', 'van', 'tot_en_met']);

      for (const rol of ['teambeheer_vlietdorp', 'kennisgever_vlietdorp', 'vernietiger_vlietdorp', 'app_heuvelstad']) {
        const lees = () => trx.selectFrom('afwezigheid').select('id').execute();
        expect([rol, await foutAls(trx, rol, lees)]).toEqual([rol, expect.stringContaining('permission denied')]);
      }
    });
  });

  it('terug weigert zolang er een einddatum ontbreekt; daarna kan het heen en weer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await sql`delete from afwezigheid where tot_en_met is null`.execute(trx);
      await legVast(trx, null)();
      await sql`savepoint terug`.execute(trx);
      await expect(m0076.down(trx)).rejects.toThrow('er is een afwezigheid zonder einddatum');
      await sql`rollback to savepoint terug`.execute(trx);

      await sql`update afwezigheid set tot_en_met = '2098-01-10' where medewerker = ${MEDEWERKER}`.execute(trx);
      await m0076.down(trx);
      expect(await foutAls(trx, 'app_vlietdorp', legVast(trx, '2098-01-10'))).toContain('permission denied');
      expect(await foutAls(trx, 'app_vlietdorp', () => trx.selectFrom('afwezigheid').select('id').execute())).toBe('');

      await m0076.up(trx);
      await m0076.up(trx);
      expect(await foutAls(trx, 'app_vlietdorp', legVast(trx, null))).toBe('');
    });
  });
});
