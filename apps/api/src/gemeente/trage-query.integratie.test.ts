import { type Kysely, sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { isQueryTeLang } from '../bezet/lock-timeout.js';
import { leesConfiguratie } from './configuratie.js';
import { databasesVanDeApi, GemeenteDatabases } from './gemeente-databases.js';

// ADR-0033, aanvulling 2026-12-25 (AUD-049), tegen postgres: een query van de API stopt na de grens, en de verbinding is daarna weer
// vrij. De grens is hier 200 ms, zodat de test niet dertig seconden duurt.

const GRENS_MS = 200;
let kort: GemeenteDatabases;
let api: GemeenteDatabases;
let zonder: GemeenteDatabases;

const eerste = (databases: GemeenteDatabases): Kysely<Schema> => databases.voor(databases.gemeenten[0]!);
const grensVan = async (database: Kysely<Schema>) =>
  (await sql<{ grens: string }>`select current_setting('statement_timeout') as grens`.execute(database)).rows[0]?.grens;

beforeAll(() => {
  const configuratie = leesConfiguratie(process.env);
  kort = databasesVanDeApi(configuratie, { DB_STATEMENT_TIMEOUT_MS: String(GRENS_MS) });
  api = databasesVanDeApi(configuratie, {});
  zonder = new GemeenteDatabases(configuratie);
});

afterAll(() => Promise.all([kort, api, zonder].map((databases) => databases?.onModuleDestroy())));

describe('een query van de API die te lang duurt (AUD-049)', () => {
  it('dertig seconden voor de API; geen grens voor wat buiten de API om draait', async () => {
    expect(await grensVan(eerste(api))).toBe('30s');
    expect(await grensVan(eerste(zonder))).toBe('0');
  });

  it('postgres stopt de query, de transactie gaat terug en de verbinding werkt daarna weer', async () => {
    const database = eerste(kort);
    // Meer dan de vijf verbindingen van de pool: kwam er geen vrij, dan wachtte de laatste hier.
    const begin = performance.now();
    const fouten = await Promise.all(
      Array.from({ length: 6 }, () =>
        database
          .transaction()
          .execute((trx) => sql`select pg_sleep(20)`.execute(trx))
          .catch((fout: unknown) => fout),
      ),
    );
    expect(fouten.map(isQueryTeLang)).toEqual(Array(6).fill(true));
    expect(performance.now() - begin).toBeLessThan(5000);
    expect(await grensVan(database)).toBe(`${GRENS_MS}ms`);
  });
});
