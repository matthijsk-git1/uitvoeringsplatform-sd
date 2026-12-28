import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0043 from './migraties/0043-namens-in-audit.js';
import type { Schema } from './schema.js';

// Migratie 0043 (ADR-0043, optie 3A): `namens` in de audit. Dat de kolom leeg mag zijn, dat de app-rol hem schrijft, dat de
// vernietiger hem niet leest, dat up herhaalbaar is, en dat down weigert zodra er een waarde in staat (LES-0014). Als
// beheerrol in een transactie die altijd teruggaat (LES-0011). Dat een waarde het herstel overleeft:
// scripts/ci/test-herstel-schema.sh.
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

/** De fout van een opdracht, binnen een savepoint: de transactie van de test gaat daarna door. Leeg als het lukt. */
async function foutVan(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const fout = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return fout;
}

const voegToe = (trx: Transaction<Schema>, objectId: string, namens?: string) =>
  trx
    .insertInto('audit')
    .values({
      gemeente: 'vlietdorp',
      actor: 'proef-0043',
      actortype: 'persoon',
      handeling: 'raadplegen',
      objecttype: 'proef',
      object_id: objectId,
      doel: 'eigen zaak volgen',
      ...(namens !== undefined && { namens }),
    })
    .execute();

describe('migratie 0043: namens in de audit', () => {
  it('de app-rol schrijft een regel met en zonder namens', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await sql`set local role app_vlietdorp`.execute(trx);
      await voegToe(trx, 'proef-0043-zonder');
      await voegToe(trx, 'proef-0043-met', 'P-kind');
      const rijen = await trx
        .selectFrom('audit')
        .select(['object_id', 'namens'])
        .where('actor', '=', 'proef-0043')
        .orderBy('object_id')
        .execute();
      expect(rijen).toEqual([
        { object_id: 'proef-0043-met', namens: 'P-kind' },
        { object_id: 'proef-0043-zonder', namens: null },
      ]);
    });
  });

  it('de app-rol kan namens niet achteraf wijzigen, en de vernietiger leest de kolom niet', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await sql`set local role app_vlietdorp`.execute(trx);
      expect(await foutVan(trx, () => sql`update audit set namens = 'x'`.execute(trx))).toContain('permission denied');
      await sql`set local role vernietiger_vlietdorp`.execute(trx);
      expect(await foutVan(trx, () => sql`select namens from audit limit 1`.execute(trx))).toContain(
        'permission denied',
      );
    });
  });

  it('up mag twee keer; down haalt een lege kolom weg en mag ook twee keer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0043.up(trx);
      await m0043.up(trx);
      // Alleen binnen deze transactie, die teruggaat: een andere test kan al een regel met namens geschreven hebben.
      await sql`update audit set namens = null where namens is not null`.execute(trx);
      await m0043.down(trx);
      await m0043.down(trx);
      expect(await foutVan(trx, () => sql`select namens from audit limit 1`.execute(trx))).toContain('namens');
      await m0043.up(trx);
      await voegToe(trx, 'proef-0043-weer', 'P-kind');
    });
  });

  it('down weigert zodra iemand namens iemand handelde', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await voegToe(trx, 'proef-0043-met', 'P-kind');
      expect(await foutVan(trx, () => m0043.down(trx))).toContain('die kolom gaat niet meer weg');
    });
  });
});
