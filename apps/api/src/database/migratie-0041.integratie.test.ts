import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0041 from './migraties/0041-correctieafhandeling-zonder-null-gat.js';
import type { Schema } from './schema.js';

// Migratie 0041 (R-017): de check `correctieafhandeling_compleet` zonder het gat bij een uitleg die NULL is. Dat up
// herhaalbaar is en down terug kan (LES-0014), en wat de check weigert. Als beheerrol in een transactie die altijd
// teruggaat (LES-0011).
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

/**
 * Voegt een afhandeling toe bij een correctieverzoek dat niet bestaat, binnen een savepoint: de check gaat voor de
 * verwijzing naar het verzoek, en een fout breekt de transactie van de test niet af.
 */
async function voegToe(
  trx: Transaction<Schema>,
  rij: { uitkomst: string; nieuweVersie: number | null; uitleg: string | null },
): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const uitkomst = await sql`insert into correctieafhandeling
        (correctieverzoek, verslag, uitkomst, nieuwe_versie, uitleg, afgehandeld_door, tijdstip)
      values ('bestaat-niet', 'bestaat-niet', ${rij.uitkomst}, ${rij.nieuweVersie}, ${rij.uitleg}, 'C-15', now())`
    .execute(trx)
    .then(
      () => '',
      (fout: unknown) => String(fout),
    );
  await sql`rollback to savepoint poging`.execute(trx);
  return uitkomst;
}

const CHECK = 'correctieafhandeling_compleet';
const ZONDER_UITLEG = { uitkomst: 'niet overgenomen', nieuweVersie: null, uitleg: null };

describe('migratie 0041: een afhandeling "niet overgenomen" vraagt een uitleg, ook in de database', () => {
  it('niet overgenomen zonder uitleg (NULL), met een lege uitleg of met een nieuwe versie: geweigerd door de check', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await voegToe(trx, ZONDER_UITLEG)).toContain(CHECK);
      expect(await voegToe(trx, { ...ZONDER_UITLEG, uitleg: '   ' })).toContain(CHECK);
      expect(await voegToe(trx, { ...ZONDER_UITLEG, uitleg: 'Klopt al.', nieuweVersie: 2 })).toContain(CHECK);
      expect(await voegToe(trx, { uitkomst: 'verwerkt', nieuweVersie: null, uitleg: null })).toContain(CHECK);
    });
  });

  it('wat hoort, laat de check door: dan weigert pas de verwijzing naar het correctieverzoek', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const metUitleg = await voegToe(trx, { ...ZONDER_UITLEG, uitleg: 'Het verslag klopt op dit punt.' });
      expect(metUitleg).not.toBe('');
      expect(metUitleg).not.toContain(CHECK);
    });
  });

  it('up mag twee keer; down zet de check van migratie 0013 terug, met het gat, en mag ook twee keer (LES-0014)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0041.up(trx);
      await m0041.up(trx);
      expect(await voegToe(trx, ZONDER_UITLEG)).toContain(CHECK);

      await m0041.down(trx);
      await m0041.down(trx);
      expect(await voegToe(trx, ZONDER_UITLEG)).not.toContain(CHECK);
    });
  });
});
