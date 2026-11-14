import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0020 from './migraties/0020-medewerker.js';
import type { Schema } from './schema.js';

// Migratie 0020 (ADR-0034): de tabel `medewerker`, alleen te lezen door de app-rol. De database is al gemigreerd. De
// test draait als beheerrol in één transactie die altijd teruggaat, zodat de gedeelde database blijft zoals hij was
// (LES-0011). Synthetische ID's en namen.
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-${run}`;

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

/** Probeert een stap en zet de transactie daarna terug naar vóór die stap; geeft de fout, of undefined. */
async function probeer(trx: Transaction<Schema>, stap: () => Promise<unknown>): Promise<unknown> {
  await sql`savepoint probeer`.execute(trx);
  const fout = await stap().then(
    () => undefined,
    (f: unknown) => f,
  );
  await sql`rollback to savepoint probeer`.execute(trx);
  return fout;
}

/** Welke rechten de app-rol van Vlietdorp op de tabel heeft. */
async function rechtenVanDeAppRol(trx: Transaction<Schema>): Promise<Record<string, boolean>> {
  const rij = await sql<Record<string, boolean>>`select
      has_table_privilege('app_vlietdorp', 'public.medewerker', 'SELECT') as lezen,
      has_table_privilege('app_vlietdorp', 'public.medewerker', 'INSERT') as toevoegen,
      has_table_privilege('app_vlietdorp', 'public.medewerker', 'UPDATE') as wijzigen,
      has_table_privilege('app_vlietdorp', 'public.medewerker', 'DELETE') as verwijderen,
      has_table_privilege('app_vlietdorp', 'public.medewerker', 'TRUNCATE') as legen`.execute(trx);
  return rij.rows[0] ?? {};
}

const ALLEEN_LEZEN = { lezen: true, toevoegen: false, wijzigen: false, verwijderen: false, legen: false };

const zet = (trx: Transaction<Schema>, medewerker: string, weergavenaam: string) =>
  trx.insertInto('medewerker').values({ id: medewerker, weergavenaam }).execute();

describe('migratie 0020: medewerker', () => {
  it('de app-rol mag de tabel alleen lezen', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await rechtenVanDeAppRol(trx)).toEqual(ALLEEN_LEZEN);
    });
  });

  it('up mag nog eens op een schema dat al nieuw is (na een herstel uit een oudere back-up); de rijen blijven', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await zet(trx, id('u-blijft'), 'Blijft Synthetisch');

      await m0020.up(trx);
      await m0020.up(trx);

      const rij = await trx.selectFrom('medewerker').selectAll().where('id', '=', id('u-blijft')).execute();
      expect(rij).toEqual([{ id: id('u-blijft'), weergavenaam: 'Blijft Synthetisch' }]);
      expect(await rechtenVanDeAppRol(trx)).toEqual(ALLEEN_LEZEN);
    });
  });

  it('down haalt de tabel weg, up zet hem terug met dezelfde rechten', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0020.down(trx);
      const weg = await sql<{ tabel: string | null }>`select to_regclass('public.medewerker')::text as tabel`.execute(
        trx,
      );
      expect(weg.rows).toEqual([{ tabel: null }]);

      await m0020.up(trx);

      await zet(trx, id('u-terug'), 'Terug Synthetisch');
      expect(await rechtenVanDeAppRol(trx)).toEqual(ALLEEN_LEZEN);
    });
  });

  it.each([
    ['een lege weergavenaam', 'u-leeg', ''],
    ['alleen spaties', 'u-spaties', '   '],
    ['een te lange weergavenaam', 'u-lang', 'x'.repeat(m0020.WEERGAVENAAM_MAX + 1)],
  ])('weigert %s', async (_omschrijving, medewerker, weergavenaam) => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(String(await probeer(trx, () => zet(trx, id(medewerker), weergavenaam)))).toMatch(
        /medewerker_weergavenaam_geldig/,
      );
    });
  });

  it('weigert een leeg ID en een tweede rij met hetzelfde ID; de langste naam mag', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(String(await probeer(trx, () => zet(trx, '', 'Geen Synthetisch')))).toMatch(/medewerker_id_geldig/);
      await zet(trx, id('u-lang'), 'x'.repeat(m0020.WEERGAVENAAM_MAX));
      expect(String(await probeer(trx, () => zet(trx, id('u-lang'), 'Dubbel Synthetisch')))).toMatch(/medewerker_pkey/);
    });
  });
});
