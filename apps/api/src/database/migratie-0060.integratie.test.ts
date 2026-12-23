import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase, maakJeugdLeeg, zetJeugdaanvraagKlaar } from '../testhulp/jeugd.testhulp.js';
import * as m0060 from './migraties/0060-alsnog-instemmen.js';
import type { Schema } from './schema.js';

// Migratie 0060 (R-025 van wmo-aanvraag, R-037 van jeugd; ADR-0031 en ADR-0037, aanvullingen "later alsnog instemmen"): wie een
// latere instemming ziet en schrijft, en dat up en down herhaalbaar zijn (LES-0014). Als beheerrol in een transactie die altijd
// teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Met de aanvraag `JA-0060` van `ouder-0060`. */
async function inTerugdraaiendeTransactie(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await maakJeugdLeeg(trx);
      await zetJeugdaanvraagKlaar(trx, '0060');
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

/** De fout van een opdracht, binnen een savepoint; leeg als het lukt. */
async function foutVan(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const fout = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return fout;
}

const stemIn = (trx: Transaction<Schema>, aanvraag = 'JA-0060', ouder = 'ouder-0060') =>
  trx.insertInto('jeugdinstemming').values({ aanvraag, ouder, tijdstip: '2027-02-10T09:00:00Z' }).execute();
const metHerkomst = (trx: Transaction<Schema>, herkomst: string) =>
  foutVan(trx, () =>
    sql`insert into instemming_portaal (persoon, tijdstip, herkomst) values ('ouder-0060', now(), ${herkomst})`.execute(
      trx,
    ),
  );

describe('migratie 0060: later alsnog instemmen met het portaal', () => {
  it('de app-rol leest en voegt toe; de vernietiger ziet alleen de persoon; niemand wijzigt of verwijdert er een', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const { rows } = await sql<{ recht: string }>`
        select rol || ' ' || lower(p) as recht
        from unnest(array['app', 'kennisgever', 'ketenverzender', 'teambeheer', 'vernietiger']) rol,
          unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
        where has_table_privilege(rol || '_vlietdorp', 'jeugdinstemming', p)`.execute(trx);
      expect(rows.map((r) => r.recht).sort()).toEqual(['app insert', 'app select']);
      const kolommen = await sql<{ kolom: string }>`
        select kolom from unnest(array['aanvraag', 'ouder', 'tijdstip']) kolom
        where has_column_privilege('vernietiger_vlietdorp', 'jeugdinstemming', kolom, 'SELECT')`.execute(trx);
      expect(kolommen.rows).toEqual([{ kolom: 'ouder' }]);
    });
  });

  it('één instemming per aanvraag, van een persoon die bestaat', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await foutVan(trx, () => stemIn(trx, 'JA-onbekend'))).toMatch(/fkey/);
      expect(await foutVan(trx, () => stemIn(trx, 'JA-0060', 'onbekend'))).toMatch(/fkey/);
      await stemIn(trx);
      expect(await foutVan(trx, () => stemIn(trx))).toMatch(/pkey/);
    });
  });

  it('bij de Wmo is `later in het portaal` een herkomst; een andere waarde niet', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await metHerkomst(trx, 'later in het portaal')).toBe('');
      expect(await metHerkomst(trx, 'aan de balie')).toMatch(/herkomst_geldig/);
    });
  });

  it('up mag twee keer; down weigert zolang een ouder later instemde, en mag daarna twee keer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await stemIn(trx);
      await m0060.up(trx);
      expect(await foutVan(trx, () => m0060.down(trx))).toContain('een ouder stemde later in');
      await trx.deleteFrom('jeugdinstemming').execute();
      await m0060.down(trx);
      await m0060.down(trx);
      expect(await metHerkomst(trx, 'later in het portaal')).toMatch(/herkomst_geldig/);
      expect(await metHerkomst(trx, 'aanvragen in het portaal')).toBe('');
      await m0060.up(trx);
      await stemIn(trx);
    });
  });
});
