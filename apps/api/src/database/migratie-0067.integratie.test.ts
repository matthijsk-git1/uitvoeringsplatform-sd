import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0067 from './migraties/0067-instellingen-besluit-en-melden.js';
import * as m0122 from './migraties/0122-controle.js';
import type { Schema } from './schema.js';

// Migratie 0067 (R-030 van wmo-aanvraag en R-007 van wmo-melding; AUD-032 en AUD-031): twee instellingen die uit staan tot de gemeente ze
// aanzet. Up is herhaalbaar en zet een keuze van de gemeente niet terug; down kan terug (LES-0014). Als beheerrol in een transactie die altijd
// teruggaat (LES-0011).
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);

const databases = new Map<string, Kysely<Schema>>();

beforeAll(() => {
  for (const { gemeente, database } of configuratie.gemeenten) {
    databases.set(
      gemeente,
      maakPostgresDatabase(
        {
          host: configuratie.host,
          poort: configuratie.poort,
          database,
          gebruiker: beheer.gebruiker,
          wachtwoord: beheer.wachtwoord,
        },
        gemeente,
      ),
    );
  }
});

afterAll(async () => {
  await Promise.all([...databases.values()].map((db) => db.destroy()));
});

class TerugDraaien extends Error {}

async function inTerugdraaiendeTransactie(
  gemeente: string,
  stappen: (trx: Transaction<Schema>) => Promise<void>,
): Promise<void> {
  const db = databases.get(gemeente);
  if (db === undefined) throw new Error(`Geen verbinding voor ${gemeente}`);
  await expect(
    db.transaction().execute(async (trx) => {
      // Migratie 0122 verving deze twee kolommen door `controle`.
      await m0122.down(trx);
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

const instelling = async (trx: Transaction<Schema>) =>
  (await sql`select voorbereider_mag_vaststellen, melden_namens_ander from gemeente_instelling`.execute(trx)).rows[0];

describe('migratie 0067 (AUD-032, AUD-031)', () => {
  it.each([
    ['vlietdorp', true],
    ['heuvelstad', false],
  ])('%s: de voorbereider stelt niet vast; melden namens een ander staat op %s', async (gemeente, namens) => {
    await inTerugdraaiendeTransactie(gemeente, async (trx) => {
      await m0067.down(trx);
      await m0067.up(trx);

      expect(await instelling(trx)).toEqual({ voorbereider_mag_vaststellen: false, melden_namens_ander: namens });
    });
  });

  it('up is herhaalbaar en laat een keuze van de gemeente staan; down mag twee keer', async () => {
    await inTerugdraaiendeTransactie('vlietdorp', async (trx) => {
      await sql`update gemeente_instelling set voorbereider_mag_vaststellen = true, melden_namens_ander = false`.execute(
        trx,
      );
      await m0067.up(trx);
      expect(await instelling(trx)).toEqual({ voorbereider_mag_vaststellen: true, melden_namens_ander: false });

      await m0067.down(trx);
      await m0067.down(trx);
      const { rows } = await sql<{ kolom: string }>`select column_name as kolom from information_schema.columns
        where table_name = 'gemeente_instelling' and column_name in ('voorbereider_mag_vaststellen', 'melden_namens_ander')`.execute(
        trx,
      );
      expect(rows).toEqual([]);
    });
  });

  it('een wijziging staat in de geschiedenis van de inrichting (R-050)', async () => {
    await inTerugdraaiendeTransactie('heuvelstad', async (trx) => {
      await sql`update gemeente_instelling set melden_namens_ander = true`.execute(trx);

      const laatste = await trx
        .selectFrom('inrichting_geschiedenis')
        .select(['soort', 'tabel', 'oud', 'nieuw'])
        .orderBy('id', 'desc')
        .executeTakeFirstOrThrow();
      expect(laatste).toMatchObject({
        soort: 'wijzigen',
        tabel: 'gemeente_instelling',
        oud: { melden_namens_ander: false },
        nieuw: { melden_namens_ander: true },
      });
    });
  });
});
