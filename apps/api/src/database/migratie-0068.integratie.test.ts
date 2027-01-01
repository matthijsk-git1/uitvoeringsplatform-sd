import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0068 from './migraties/0068-ondertekening-per-domein.js';
import * as m0117 from './migraties/0117-ondertekening-met-ingangsdag.js';
import type { Schema } from './schema.js';

// Migratie 0068 (R-043 van jeugd; AUD-030): Jeugd ondertekent met een eigen functie en een eigen mandaatbesluit. Up is herhaalbaar en zet een
// keuze van de gemeente niet terug; down kan terug (LES-0014). Als beheerrol in een transactie die altijd teruggaat (LES-0011).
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
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

// De kolommen bestaan alleen nog zonder migratie 0117, die ze door de tabel `ondertekening` verving: elke test gaat eerst zo ver terug.
interface Kolommen {
  functie: string | null;
  mandaatbesluit: string | null;
  jeugd_functie: string | null;
  jeugd_mandaatbesluit: string | null;
}

async function instelling(trx: Transaction<Schema>): Promise<Kolommen | undefined> {
  const { rows } = await sql<Kolommen>`
    select functie, mandaatbesluit, jeugd_functie, jeugd_mandaatbesluit from gemeente_instelling`.execute(trx);
  return rows[0];
}

const zet = (
  trx: Transaction<Schema>,
  { jeugd_functie, jeugd_mandaatbesluit }: Pick<Kolommen, 'jeugd_functie' | 'jeugd_mandaatbesluit'>,
) =>
  sql`update gemeente_instelling set jeugd_functie = ${jeugd_functie}, jeugd_mandaatbesluit = ${jeugd_mandaatbesluit}`.execute(
    trx,
  );

async function foutVan(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const fout = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return fout;
}

describe('migratie 0068 (AUD-030)', () => {
  it.each([
    ['vlietdorp', 'Mandaatbesluit Jeugd Vlietdorp 2026 (synthetisch)'],
    ['heuvelstad', 'Mandaatbesluit Jeugd Heuvelstad 2026 (synthetisch)'],
  ])('%s: Jeugd krijgt een eigen functie en mandaatbesluit, en die van de Wmo blijven', async (gemeente, mandaat) => {
    await inTerugdraaiendeTransactie(gemeente, async (trx) => {
      await m0117.down(trx);
      const voor = await instelling(trx);
      await m0068.down(trx);
      await m0068.up(trx);

      expect(await instelling(trx)).toEqual({
        functie: voor?.functie,
        mandaatbesluit: voor?.mandaatbesluit,
        jeugd_functie: 'teammanager Jeugd',
        jeugd_mandaatbesluit: mandaat,
      });
    });
  });

  it('up is herhaalbaar en vult niet in wat de gemeente leeg maakte; down mag twee keer', async () => {
    await inTerugdraaiendeTransactie('vlietdorp', async (trx) => {
      await m0117.down(trx);
      await zet(trx, { jeugd_functie: 'afdelingshoofd (synthetisch)', jeugd_mandaatbesluit: null });
      await m0068.up(trx);
      expect(await instelling(trx)).toMatchObject({
        jeugd_functie: 'afdelingshoofd (synthetisch)',
        jeugd_mandaatbesluit: null,
      });

      await m0068.down(trx);
      await m0068.down(trx);
      const { rows } = await sql<{ kolom: string }>`select column_name as kolom from information_schema.columns
        where table_name = 'gemeente_instelling' and column_name in ('jeugd_functie', 'jeugd_mandaatbesluit')`.execute(
        trx,
      );
      expect(rows).toEqual([]);
    });
  });

  it('beide zijn gevuld of null, niet leeg', async () => {
    await inTerugdraaiendeTransactie('vlietdorp', async (trx) => {
      await m0117.down(trx);
      expect(await foutVan(trx, () => zet(trx, { jeugd_functie: ' ', jeugd_mandaatbesluit: null }))).toMatch(
        /gemeente_instelling_jeugd_functie_gevuld/,
      );
      expect(await foutVan(trx, () => zet(trx, { jeugd_functie: null, jeugd_mandaatbesluit: '' }))).toMatch(
        /gemeente_instelling_jeugd_mandaatbesluit_gevuld/,
      );
      expect(await foutVan(trx, () => zet(trx, { jeugd_functie: null, jeugd_mandaatbesluit: null }))).toBe('');
    });
  });

  it('een wijziging staat in de geschiedenis van de inrichting (R-050)', async () => {
    await inTerugdraaiendeTransactie('heuvelstad', async (trx) => {
      await m0117.down(trx);
      await zet(trx, { jeugd_functie: 'afdelingshoofd (synthetisch)', jeugd_mandaatbesluit: null });

      const laatste = await trx
        .selectFrom('inrichting_geschiedenis')
        .select(['soort', 'tabel', 'oud', 'nieuw'])
        .orderBy('id', 'desc')
        .executeTakeFirstOrThrow();
      expect(laatste).toMatchObject({
        soort: 'wijzigen',
        tabel: 'gemeente_instelling',
        oud: { jeugd_functie: 'teammanager Jeugd' },
        nieuw: { jeugd_functie: 'afdelingshoofd (synthetisch)' },
      });
    });
  });
});
