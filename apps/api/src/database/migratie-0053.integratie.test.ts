import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesCategorieen } from '../archief/adapters/database/bewaring-opslag.js';
import { AF_TE_SLUITEN_TAKEN } from '../jeugd/domain/taken.js';
import { beheerdatabase, maakJeugdLeeg, zetJeugdbesluitKlaar } from '../testhulp/jeugd.testhulp.js';
import * as m0053 from './migraties/0053-jeugddossier-sluiten.js';
import * as m0110 from './migraties/0110-bewaartermijn-inkomen.js';
import type { Schema } from './schema.js';

// Migratie 0053 (R-046 in docs/context/jeugd/regels.md): wie een sluiting ziet en schrijft, een categorie per domein, en dat up en down
// herhaalbaar zijn (LES-0014). Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Met een besluit over de aanvraag `JA-0053`. */
async function inTerugdraaiendeTransactie(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await maakJeugdLeeg(trx);
      await zetJeugdbesluitKlaar(trx, '0053');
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

const TIJDSTIP = '2027-03-22T10:00:00Z';
const SLUITING = { aanvraag: 'JA-0053', actor: 'u-proef', tijdstip: TIJDSTIP, retouren_gezien: 0 };
const sluit = (trx: Transaction<Schema>) => trx.insertInto('jeugdsluiting').values(SLUITING).execute();

describe('migratie 0053: het dossier van Jeugd sluiten en bewaren', () => {
  it('de app-rol leest en sluit; teambeheer ziet alleen welke aanvraag dicht is; de andere rollen niets', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const { rows } = await sql<{ recht: string }>`
        select rol || ' ' || kolom || ' ' || lower(p) as recht
        from unnest(array['app', 'kennisgever', 'ketenverzender', 'teambeheer', 'vernietiger']) rol,
          unnest(array['aanvraag', 'actor', 'tijdstip', 'retouren_gezien']) kolom, unnest(array['SELECT', 'INSERT', 'UPDATE']) p
        where has_column_privilege(rol || '_vlietdorp', 'jeugdsluiting', kolom, p)
          or has_table_privilege(rol || '_vlietdorp', 'jeugdsluiting', 'DELETE')
        order by 1`.execute(trx);
      expect(rows.map((r) => r.recht)).toEqual([
        'app aanvraag insert',
        'app aanvraag select',
        'app actor insert',
        'app actor select',
        'app retouren_gezien insert',
        'app retouren_gezien select',
        'app tijdstip insert',
        'app tijdstip select',
        'teambeheer aanvraag select',
      ]);
    });
  });

  it('van de mail ziet de app-rol alleen of er een uitkomst is, niet waarom of naar welk adres', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const { rows } = await sql<{ kolom: string }>`
        select attname as kolom from pg_attribute
        where attrelid = 'jeugdkennisgeving'::regclass and attnum > 0 and not attisdropped
          and has_column_privilege('app_vlietdorp', 'jeugdkennisgeving', attname, 'SELECT')
        order by 1`.execute(trx);
      expect(rows.map((r) => r.kolom)).toEqual(['bericht', 'uitkomst']);
    });
  });

  it('een dossier sluit één keer, en alleen een aanvraag die bestaat', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await sluit(trx);
      expect(await foutVan(trx, () => sluit(trx))).toMatch(/jeugdsluiting_pkey/);
      const onbekend = { ...SLUITING, aanvraag: 'JA-onbekend' };
      expect(await foutVan(trx, () => trx.insertInto('jeugdsluiting').values(onbekend).execute())).toMatch(/fkey/);
    });
  });

  it('elk domein heeft zijn eigen categorie voor "verstrekt": vijftien jaar voor de Wmo, twintig voor Jeugd (B-052)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const alles = [await leesCategorieen(trx, 'wmo'), await leesCategorieen(trx, 'jeugd')];
      expect(alles.map((c) => c.map((x) => [x.nummer, x.bewaartermijnJaren]))).toEqual([
        [['8.1.1', 15]],
        [['8.1.2', 20]],
      ]);
      const rij = {
        nummer: '8.9',
        omschrijving: 'Verzonnen',
        bewaartermijn_jaren: 5,
        grondslag: 'geen',
        resultaat: 'verstrekt',
      };
      const voegToe = (domein: string) =>
        foutVan(trx, () =>
          trx
            .insertInto('bewaarcategorie')
            .values({ ...rij, domein })
            .execute(),
        );
      expect(await voegToe('jeugd')).toMatch(/bewaarcategorie_een_per_resultaat/);
      expect(await voegToe('participatie')).toMatch(/bewaarcategorie_domein_geldig/);
      await trx.deleteFrom('bewaarcategorie').where('domein', '=', 'jeugd').execute();
      expect(await leesCategorieen(trx, 'jeugd')).toEqual([]);
    });
  });

  it('elke taak die het domein laat afsluiten, kan ook in de tabel', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const afsluiten = (taak: string, retouren_gezien: number | null) =>
        foutVan(trx, () =>
          trx
            .insertInto('jeugdtaakafsluiting')
            .values({
              aanvraag: 'JA-0053',
              taak,
              toewijzingstaak: null,
              retouren_gezien,
              tijdstip: TIJDSTIP,
              actor: 'u-proef',
            })
            .execute(),
        );
      // De taak over een toewijzing vraagt ook welke; die toetst migratie 0052.
      for (const taak of AF_TE_SLUITEN_TAKEN.filter((t) => t !== 'toewijzing')) {
        // Alleen bij een laat antwoord hoort het aantal antwoorden, en daar altijd.
        const [goed, fout] = taak === 'retourbericht na sluiten' ? [1, null] : [null, 1];
        expect(await afsluiten(taak, goed)).toBe('');
        expect(await afsluiten(taak, fout)).toMatch(/retouren_gezien_klopt/);
      }
      expect(await afsluiten('iets anders', null)).toMatch(/taak_geldig/);
    });
  });

  it('up mag twee keer en laat een aangepaste termijn staan; down weigert zolang er een dossier dicht is', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await trx.updateTable('bewaarcategorie').set({ bewaartermijn_jaren: 25 }).where('nummer', '=', '8.1.2').execute();
      // De nieuwste eerst terug: 0053 kent de termijnen van Inkomen niet.
      await m0110.down(trx);
      await m0053.up(trx);
      expect((await leesCategorieen(trx, 'jeugd')).map((c) => c.bewaartermijnJaren)).toEqual([25]);
      await sluit(trx);
      expect(await foutVan(trx, () => m0053.down(trx))).toContain('de tabel gaat niet weg');
      await sql`delete from jeugdsluiting`.execute(trx);
      await m0053.down(trx);
      await m0053.down(trx);
      const { rows } = await sql<{ nummer: string }>`select nummer from bewaarcategorie`.execute(trx);
      expect(rows).toEqual([{ nummer: '8.1.1' }]);
      await m0053.up(trx);
      await sluit(trx);
      expect((await leesCategorieen(trx, 'jeugd')).map((c) => c.bewaartermijnJaren)).toEqual([20]);
    });
  });
});
