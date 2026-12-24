import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0034 from './migraties/0034-taak-retourbericht.js';
import type { Schema } from './schema.js';

// Migratie 0034 (R-032; ADR-0038, optie 4A en 6A): de taak `retourbericht`. Wat de verzender op `taak` mag, en dat up
// herhaalbaar is en down de taken van deze soort weghaalt (LES-0014). Als beheerrol in één transactie die altijd
// teruggaat (LES-0011). Wat de checks afdwingen en wat de verzender ermee doet:
// `wmo-aanvraag/ketenverzender.integratie.test.ts`.
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);

let db: Kysely<Schema>;

beforeAll(() => {
  const vlietdorp = configuratie.gemeenten.find((g) => g.gemeente === 'vlietdorp');
  if (!vlietdorp) throw new Error('Geen verbinding voor vlietdorp');
  db = maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: vlietdorp.database,
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    vlietdorp.gemeente,
  );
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

/** De kolommen van `taak` die de rol mag lezen, en of hij mag toevoegen, wijzigen en verwijderen. */
async function rechten(trx: Transaction<Schema>, rol: string) {
  const { rows } = await sql<{ kolom: string }>`
    select column_name as kolom from information_schema.columns
    where table_schema = current_schema() and table_name = 'taak'
      and has_column_privilege(${rol}, 'taak', column_name, 'SELECT')
    order by column_name`.execute(trx);
  const mag = await sql<{ i: boolean; u: boolean; d: boolean }>`
    select has_table_privilege(${rol}, 'taak', 'INSERT') as i, has_table_privilege(${rol}, 'taak', 'UPDATE') as u,
      has_table_privilege(${rol}, 'taak', 'DELETE') as d`.execute(trx);
  return { leest: rows.map((r) => r.kolom), ...mag.rows[0] };
}

const constraints = async (trx: Transaction<Schema>) =>
  (
    await sql<{ naam: string }>`
      select conname as naam from pg_constraint where conrelid = 'taak'::regclass and contype = 'c' order by conname`.execute(
      trx,
    )
  ).rows.map((r) => r.naam);

/**
 * Up van 0034 draait alleen opnieuw zolang er geen taak is die pas later mocht: `niet verzonden` (migratie 0042) of een tweede taak bij
 * hetzelfde bericht (migratie 0064). De proefdatabase kan die van een andere test hebben.
 */
async function zonderLatereTaken(trx: Transaction<Schema>): Promise<void> {
  await sql`delete from taakafhandeling where taak in (select id from taak where soort = 'retourbericht')`.execute(trx);
  await sql`delete from taak where soort = 'retourbericht'`.execute(trx);
}

describe('migratie 0034: de taak retourbericht', () => {
  it('de verzender voegt een taak toe en leest alleen of ze er is; de kennisgever en teambeheer niets erbij', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await rechten(trx, 'ketenverzender_vlietdorp')).toEqual({
        // De aanleiding sinds migratie 0064.
        leest: ['aanleiding', 'id', 'soort', 'uitgaand_bericht'],
        i: true,
        u: false,
        d: false,
      });
      expect(await rechten(trx, 'kennisgever_vlietdorp')).toMatchObject({ i: false, u: false, d: false });
      // De app-rol leest en voegt toe, zoals sinds migratie 0005; wijzigen en verwijderen niet.
      expect(await rechten(trx, 'app_vlietdorp')).toMatchObject({ i: true, u: false, d: false });
    });
  });

  it('up mag twee keer; down haalt de taken retourbericht, de kolommen en de rechten weg en mag twee keer; daarna weer up (LES-0014)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await zonderLatereTaken(trx);
      await m0034.up(trx);
      await m0034.up(trx);
      expect(await constraints(trx)).toEqual([
        'taak_compleet_per_soort',
        'taak_retourbericht_alleen_bij_soort',
        'taak_soort_geldig',
      ]);

      await m0034.down(trx);
      await m0034.down(trx);
      expect(await constraints(trx)).toEqual(['taak_compleet_per_soort', 'taak_soort_geldig']);
      expect(await trx.selectFrom('taak').select('id').where('soort', '=', 'retourbericht').execute()).toEqual([]);
      const { rows } = await sql<{ kolom: string }>`
        select column_name as kolom from information_schema.columns
        where table_name = 'taak' and column_name in ('uitgaand_bericht', 'aanleiding')`.execute(trx);
      expect(rows).toEqual([]);
      expect(await rechten(trx, 'ketenverzender_vlietdorp')).toEqual({ leest: [], i: false, u: false, d: false });

      await m0034.up(trx);
      expect((await rechten(trx, 'ketenverzender_vlietdorp')).i).toBe(true);
    });
  });

  it('up weigert als de rol van de verzender ontbreekt, met de aanwijzing voor het volume', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await sql`alter role ketenverzender_vlietdorp rename to ketenverzender_weg`.execute(trx);
      await zonderLatereTaken(trx);
      await sql`savepoint probeer`.execute(trx);
      const fout = await m0034.up(trx).then(
        () => undefined,
        (f: unknown) => f,
      );
      await sql`rollback to savepoint probeer`.execute(trx);
      expect(String(fout)).toMatch(/rol ketenverzender_vlietdorp ontbreekt.*pnpm infra:down/);
    });
  });
});
