import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0033 from './migraties/0033-nagebootste-keten.js';
import type { Schema } from './schema.js';

// Migratie 0033 (ADR-0038, optie 5A, aanvulling bij stap C4): de aanwijzing voor de nagebootste keten. Wat elke rol
// mag, en dat up herhaalbaar is (LES-0014). Als beheerrol in één transactie die altijd teruggaat (LES-0011). Wat de
// tabel afdwingt en wat de verzender ermee doet: `wmo-aanvraag/ketenverzender.integratie.test.ts`.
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

/** De rechten van de rol op de tabel, als `S`, `I`, `U`, `D` en `T`. */
async function rechten(trx: Transaction<Schema>, rol: string): Promise<string> {
  const { rows } = await sql<{ rechten: string | null }>`
    select string_agg(left(p, 1), '' order by o)
      filter (where has_table_privilege(${rol}, 'nagebootste_keten_aanwijzing', p)) as rechten
    from unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) with ordinality as x(p, o)`.execute(trx);
  return rows[0]?.rechten ?? '';
}

describe('migratie 0033: de aanwijzing voor de nagebootste keten', () => {
  it('alleen de verzender leest; de app-rol, de kennisgever en teambeheer krijgen niets', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await rechten(trx, 'ketenverzender_vlietdorp')).toBe('S');
      for (const rol of ['app_vlietdorp', 'kennisgever_vlietdorp', 'teambeheer_vlietdorp']) {
        expect(await rechten(trx, rol)).toBe('');
      }
    });
  });

  it('up mag twee keer; down mag twee keer; daarna weer up (LES-0014)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0033.up(trx);
      await m0033.up(trx);
      await m0033.down(trx);
      await m0033.down(trx);
      const { rows } = await sql<{ aantal: string }>`
        select count(*) as aantal from pg_class
        where relnamespace = 'public'::regnamespace and relname = 'nagebootste_keten_aanwijzing'`.execute(trx);
      expect(Number(rows[0]?.aantal)).toBe(0);
      await m0033.up(trx);
      expect(await rechten(trx, 'ketenverzender_vlietdorp')).toBe('S');
    });
  });

  it('up weigert als de rol van de verzender ontbreekt, met de aanwijzing voor het volume', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await sql`alter role ketenverzender_vlietdorp rename to ketenverzender_weg`.execute(trx);
      await sql`savepoint probeer`.execute(trx);
      const fout = await m0033.up(trx).then(
        () => undefined,
        (f: unknown) => f,
      );
      await sql`rollback to savepoint probeer`.execute(trx);
      expect(String(fout)).toMatch(/rol ketenverzender_vlietdorp ontbreekt.*pnpm infra:down/);
    });
  });
});
