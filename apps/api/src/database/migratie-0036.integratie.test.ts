import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0036 from './migraties/0036-teambeheer-ziet-open-taken.js';
import type { Schema } from './schema.js';

// Migratie 0036 (R-023, BH8; ADR-0038, optie 6A): teambeheer_<gemeente> leest van een taak en een taakafhandeling
// alleen wat nodig is om een open taak te tellen. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
// Wat de use case ermee doet: `beheer/beheer.integratie.test.ts`.
const ROL = 'teambeheer_vlietdorp';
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

/** De kolommen van de tabel die de rol mag lezen, en of hij mag toevoegen, wijzigen en verwijderen. */
async function rechten(trx: Transaction<Schema>, tabel: string) {
  const { rows } = await sql<{ kolom: string }>`
    select column_name as kolom from information_schema.columns
    where table_schema = current_schema() and table_name = ${tabel}
      and has_column_privilege(${ROL}, ${tabel}, column_name, 'SELECT')
    order by column_name`.execute(trx);
  const mag = await sql<{ i: boolean; u: boolean; d: boolean }>`
    select has_table_privilege(${ROL}, ${tabel}, 'INSERT') as i, has_table_privilege(${ROL}, ${tabel}, 'UPDATE') as u,
      has_table_privilege(${ROL}, ${tabel}, 'DELETE') as d`.execute(trx);
  return { leest: rows.map((r) => r.kolom), ...mag.rows[0] };
}

// `aangemaakt` komt van migratie 0081, die hier blijft staan: alleen de laatste overdracht telt (AUD-067).
const MET_ONTSTAAN = ['aangemaakt', 'id', 'melding', 'soort'];

describe('migratie 0036: teambeheer ziet of er een open taak is', () => {
  it('van een taak alleen ID, melding, soort en het ontstaan; van een afhandeling alleen de taak; niets schrijven', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await rechten(trx, 'taak')).toEqual({ leest: MET_ONTSTAAN, i: false, u: false, d: false });
      expect(await rechten(trx, 'taakafhandeling')).toEqual({ leest: ['taak'], i: false, u: false, d: false });
    });
  });

  it('up mag twee keer; down haalt de rechten weg en mag twee keer; daarna weer up (LES-0014)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0036.up(trx);
      await m0036.up(trx);
      expect((await rechten(trx, 'taak')).leest).toEqual(MET_ONTSTAAN);

      await m0036.down(trx);
      await m0036.down(trx);
      expect((await rechten(trx, 'taak')).leest).toEqual(['aangemaakt']);
      expect((await rechten(trx, 'taakafhandeling')).leest).toEqual([]);

      await m0036.up(trx);
      expect((await rechten(trx, 'taakafhandeling')).leest).toEqual(['taak']);
    });
  });

  it('up weigert als de rol ontbreekt, met de aanwijzing voor het volume', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await sql`alter role teambeheer_vlietdorp rename to teambeheer_weg`.execute(trx);
      const fout = await m0036.up(trx).then(
        () => undefined,
        (f: unknown) => f,
      );
      expect(String(fout)).toMatch(/rol teambeheer_vlietdorp ontbreekt/);
    });
  });
});
