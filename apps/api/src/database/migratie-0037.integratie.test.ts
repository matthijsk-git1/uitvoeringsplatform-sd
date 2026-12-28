import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0037 from './migraties/0037-bewaarcategorie.js';
import type { Schema } from './schema.js';

// Migratie 0037 (R-034; ADR-0040, optie 1A): de bewaarcategorieën van de gemeente. Wat elke rol mag, wat de tabel
// afdwingt, de inhoud voor de testgemeenten, en dat up herhaalbaar is (LES-0014). Als beheerrol in één transactie die
// altijd teruggaat (LES-0011). Wat de API ermee afleidt: `archief/bewaring.integratie.test.ts`.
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

/** De rechten van de rol op de tabel, als `S`, `I`, `U`, `D` en `T`. */
async function rechten(trx: Transaction<Schema>, rol: string): Promise<string> {
  const { rows } = await sql<{ rechten: string | null }>`
    select string_agg(left(p, 1), '' order by o)
      filter (where has_table_privilege(${rol}, 'bewaarcategorie', p)) as rechten
    from unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) with ordinality as x(p, o)`.execute(trx);
  return rows[0]?.rechten ?? '';
}

/** Probeert een rij toe te voegen en geeft de naam van de constraint die weigert, of undefined. */
async function geweigerdDoor(
  trx: Transaction<Schema>,
  rij: { nummer: string; omschrijving: string; bewaartermijn_jaren: number; grondslag: string; resultaat: string },
): Promise<string | undefined> {
  await sql`savepoint probeer`.execute(trx);
  const fout = await trx
    .insertInto('bewaarcategorie')
    .values(rij)
    .execute()
    .then(
      () => undefined,
      (f: unknown) => f,
    );
  await sql`rollback to savepoint probeer`.execute(trx);
  return fout === undefined ? undefined : String((fout as { constraint?: string }).constraint ?? fout);
}

const GELDIG = {
  nummer: '8.2',
  omschrijving: 'Synthetische categorie',
  bewaartermijn_jaren: 5,
  grondslag: 'Synthetische grondslag',
  resultaat: 'verstrekt',
};

describe('migratie 0037: de bewaarcategorieën van de gemeente', () => {
  it('de app-rol en sinds migratie 0078 het beheer lezen alleen; de kennisgever en de ketenverzender krijgen niets', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await rechten(trx, 'app_vlietdorp')).toBe('S');
      expect(await rechten(trx, 'teambeheer_vlietdorp')).toBe('S');
      for (const rol of ['kennisgever_vlietdorp', 'ketenverzender_vlietdorp']) {
        expect(await rechten(trx, rol)).toBe('');
      }
    });
  });

  it('Vlietdorp heeft 8.1.1: vijftien jaar, Wmo 2015 art. 5.3.4, bij het resultaat verstrekt (B-052)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const rij = await trx.selectFrom('bewaarcategorie').selectAll().where('nummer', '=', '8.1.1').executeTakeFirst();
      expect(rij).toEqual({
        nummer: '8.1.1',
        omschrijving: 'Wmo-voorziening verstrekt',
        bewaartermijn_jaren: 15,
        // Migratie 0110: een termijn in weken bestaat alleen bij Inkomen.
        bewaartermijn_weken: null,
        grondslag: 'Wmo 2015 art. 5.3.4',
        resultaat: 'verstrekt',
        // Migratie 0053: elke categorie hoort bij een domein.
        domein: 'wmo',
      });
    });
  });

  it('hoogstens één categorie per resultaat, en alleen een geldige rij', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      // 8.1.1 staat er al voor `verstrekt`.
      expect(await geweigerdDoor(trx, GELDIG)).toBe('bewaarcategorie_een_per_resultaat');
      await trx.deleteFrom('bewaarcategorie').execute();
      expect(await geweigerdDoor(trx, GELDIG)).toBeUndefined();
      expect(await geweigerdDoor(trx, { ...GELDIG, nummer: 'acht' })).toBe('bewaarcategorie_nummer_geldig');
      expect(await geweigerdDoor(trx, { ...GELDIG, nummer: '8.1.1.1.1' })).toBe('bewaarcategorie_nummer_geldig');
      expect(await geweigerdDoor(trx, { ...GELDIG, omschrijving: ' ' })).toBe('bewaarcategorie_omschrijving_gevuld');
      expect(await geweigerdDoor(trx, { ...GELDIG, bewaartermijn_jaren: 0 })).toBe('bewaarcategorie_termijn_geldig');
      expect(await geweigerdDoor(trx, { ...GELDIG, grondslag: '' })).toBe('bewaarcategorie_grondslag_gevuld');
      expect(await geweigerdDoor(trx, { ...GELDIG, resultaat: 'geweigerd' })).toBe('bewaarcategorie_resultaat_geldig');
    });
  });

  it('up mag twee keer en laat een aangepaste rij staan; down mag twee keer; daarna weer up (LES-0014)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      // Een gemeente die van het selectiebesluit afwijkt (B-039 art. 3.9): de migratie zet de rij niet terug.
      await trx.updateTable('bewaarcategorie').set({ bewaartermijn_jaren: 20 }).where('nummer', '=', '8.1.1').execute();
      await m0037.up(trx);
      await m0037.up(trx);
      const rijen = await trx
        .selectFrom('bewaarcategorie')
        .select(['nummer', 'bewaartermijn_jaren'])
        .where('domein', '=', 'wmo')
        .execute();
      expect(rijen).toEqual([{ nummer: '8.1.1', bewaartermijn_jaren: 20 }]);
      await m0037.down(trx);
      await m0037.down(trx);
      const { rows } = await sql<{ aantal: string }>`
        select count(*) as aantal from pg_class
        where relnamespace = 'public'::regnamespace and relname = 'bewaarcategorie'`.execute(trx);
      expect(Number(rows[0]?.aantal)).toBe(0);
      await m0037.up(trx);
      expect(await rechten(trx, 'app_vlietdorp')).toBe('S');
      expect(await trx.selectFrom('bewaarcategorie').select('nummer').execute()).toEqual([{ nummer: '8.1.1' }]);
    });
  });
});
