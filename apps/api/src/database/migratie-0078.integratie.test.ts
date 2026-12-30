import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0078 from './migraties/0078-inrichting-bekijken.js';
import type { Schema } from './schema.js';

// Migratie 0078 (R-050; ADR-0035 en ADR-0051, aanvulling 2026-12-25; AUD-014): het beheer leest de inrichting en wanneer ze voor het laatst
// veranderde, en niets van de geschiedenis zelf. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
const ROL = 'teambeheer_vlietdorp';
const TABELLEN = [
  'aanbieder',
  'bewaarcategorie',
  'gemeente_instelling',
  'inrichting_laatst_gewijzigd',
  'jeugdproduct',
  'verdeelregel',
  'verdeelregel_wijk',
  'voorziening',
  'voorziening_product',
];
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

/** Wat het beheer met deze tabellen en de geschiedenis eronder mag. */
async function rechten(trx: Transaction<Schema>): Promise<string[]> {
  const { rows } = await sql<{ recht: string }>`
    select c.relname || ' ' || p as recht
    from pg_class c, unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
    where c.relnamespace = 'public'::regnamespace and c.relname in (${sql.join([...TABELLEN, 'inrichting_geschiedenis'])})
      and has_table_privilege(${ROL}, c.oid, p)
    order by 1`.execute(trx);
  return rows.map((r) => r.recht);
}

/** De kolommen van de instelling die het beheer mag lezen of wijzigen. */
async function kolommen(trx: Transaction<Schema>, recht: 'SELECT' | 'UPDATE'): Promise<string[]> {
  const { rows } = await sql<{ kolom: string }>`
    select attname as kolom from pg_attribute
    where attrelid = 'gemeente_instelling'::regclass and attnum > 0 and not attisdropped
      and has_column_privilege(${ROL}, attrelid, attnum, ${recht})
    order by 1`.execute(trx);
  return rows.map((r) => r.kolom);
}

const laatst = async (trx: Transaction<Schema>, tabel: string) =>
  new Map(
    (
      await trx
        .selectFrom('inrichting_laatst_gewijzigd')
        .select(['veld', 'tijdstip'])
        .where('tabel', '=', tabel)
        .execute()
    ).map((r) => [r.veld, r.tijdstip.getTime()]),
  );

describe('migratie 0078: het beheer leest de inrichting', () => {
  it('alleen lezen, en wijzigen alleen welk team nieuwe zaken krijgt en of er geteld wordt; up en down mogen twee keer', async () => {
    await inTransactie(async (trx) => {
      const met = TABELLEN.map((t) => `${t} SELECT`);
      // Of de gemeente telt welke schermen gebruikt worden, kwam er met migratie 0128 bij (R-087).
      const teams = ['gebruik_tellen', 'inkomensteam', 'jeugdteam', 'wmo_team'];
      expect(await rechten(trx)).toEqual(met);
      await m0078.up(trx);
      expect(await rechten(trx)).toEqual(met);
      expect(await kolommen(trx, 'UPDATE')).toEqual(teams);
      await m0078.down(trx);
      await m0078.down(trx);
      expect(await rechten(trx)).toEqual([]);
      // Zo ver terug is er nog geen inkomensteam (migratie 0087) en geen tellen (0128): het leesrecht daarop komt niet terug.
      const toen = ['jeugdteam', 'wmo_team'];
      expect([await kolommen(trx, 'SELECT'), await kolommen(trx, 'UPDATE')]).toEqual([toen, teams]);
      await m0078.up(trx);
      expect(await rechten(trx)).toEqual(met);
    });
  });

  it('bij de instelling telt alleen het veld dat veranderde; een andere tabel telt als geheel, ook na verwijderen', async () => {
    await inTransactie(async (trx) => {
      const nu = (await sql<{ nu: Date }>`select now() as nu`.execute(trx)).rows[0]?.nu.getTime();
      const voor = await laatst(trx, 'gemeente_instelling');
      await sql`update gemeente_instelling set gemeentecode = '0078'`.execute(trx);
      const na = await laatst(trx, 'gemeente_instelling');
      expect(na.get('gemeentecode')).toBe(nu);
      expect([...na].filter(([veld]) => veld !== 'gemeentecode')).toEqual(
        [...voor].filter(([veld]) => veld !== 'gemeentecode'),
      );

      await trx
        .insertInto('aanbieder')
        .values({ id: 'aanbieder-0078', naam: 'Aanbieder 0078 (synthetisch)', agb_code: '00000078' })
        .execute();
      await trx.deleteFrom('aanbieder').where('id', '=', 'aanbieder-0078').execute();
      expect(await laatst(trx, 'aanbieder')).toEqual(new Map([[null, nu]]));
    });
  });

  it('de rol van het beheer leest de inrichting, en van de geschiedenis niets', async () => {
    await inTransactie(async (trx) => {
      // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- een vaste rolnaam uit deze test, geen invoer
      await sql`set local role ${sql.id(ROL)}`.execute(trx);
      expect((await trx.selectFrom('gemeente_instelling').selectAll().execute()).length).toBe(1);
      await trx.selectFrom('inrichting_laatst_gewijzigd').selectAll().execute();
      await sql`savepoint proef`.execute(trx);
      await expect(sql`select 1 from inrichting_geschiedenis`.execute(trx)).rejects.toThrow(/permission denied/);
      await sql`rollback to savepoint proef`.execute(trx);
      await expect(sql`update gemeente_instelling set gemeentecode = '0078'`.execute(trx)).rejects.toThrow(
        /permission denied/,
      );
    });
  });
});
