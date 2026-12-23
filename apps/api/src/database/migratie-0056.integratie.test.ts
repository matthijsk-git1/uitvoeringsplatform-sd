import { type Kysely, type RawBuilder, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { Beschikbaarheid } from '../gemeente/beschikbaarheid.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { laatsteMigratie } from './migraties/index.js';
import * as m0056 from './migraties/0056-app-leest-de-stand.js';
import type { Schema } from './schema.js';

// Migratie 0056 (AUD-048; ADR-0014, aanvulling 2026-12-23): de app leest de naam van de laatste migratie, en verder niets van die
// tabel. Als beheerrol in een transactie die altijd teruggaat (LES-0011); up is herhaalbaar (LES-0014).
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

/** Doet de vraag met de rol van de app, en geeft de foutcode of `ja`. */
async function mag(trx: Transaction<Schema>, vraag: RawBuilder<unknown>): Promise<string> {
  await sql`savepoint proef`.execute(trx);
  try {
    await sql`set local role app_vlietdorp`.execute(trx);
    await vraag.execute(trx);
    return 'ja';
  } catch (fout) {
    return String((fout as { code?: unknown }).code);
  } finally {
    await sql`rollback to savepoint proef`.execute(trx);
  }
}
const GEWEIGERD = '42501';

describe('migratie 0056: de app leest de stand van de migraties', () => {
  it('up geeft alleen het lezen van de naam, en kan nog een keer; down haalt het weg', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0056.down(trx);
      expect(await mag(trx, sql`select max(name) from kysely_migration`)).toBe(GEWEIGERD);
      await m0056.up(trx);
      await m0056.up(trx);
      expect(await mag(trx, sql`select max(name) from kysely_migration`)).toBe('ja');
      expect(await mag(trx, sql`select * from kysely_migration`)).toBe(GEWEIGERD);
      expect(await mag(trx, sql`update kysely_migration set name = 'x'`)).toBe(GEWEIGERD);
      expect(await mag(trx, sql`delete from kysely_migration`)).toBe(GEWEIGERD);
      expect(await mag(trx, sql`insert into kysely_migration values ('x', 'y')`)).toBe(GEWEIGERD);
    });
  });

  it('de API ziet met de eigen rol dat het schema past bij de code', async () => {
    const databases = new GemeenteDatabases(configuratie);
    try {
      expect(new Set((await new Beschikbaarheid(databases, laatsteMigratie()).standen()).values())).toEqual(
        new Set(['beschikbaar']),
      );
    } finally {
      await databases.onModuleDestroy();
    }
  });
});
