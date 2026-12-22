import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0044 from './migraties/0044-domein-bij-team.js';
import type { Schema } from './schema.js';

// Migratie 0044 (ADR-0042; R-041 in docs/context/jeugd/regels.md): een team hoort bij één domein. Dat een team zonder
// opgave van de Wmo is, dat een onbekend domein niet kan, dat het domein voor geen enkele rol verandert, en dat up en down
// herhaalbaar zijn (LES-0014). Als beheerrol in een transactie die altijd teruggaat (LES-0011).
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

const ID = 'proef-0044';

describe('migratie 0044: een team hoort bij één domein', () => {
  it('zonder opgave van de Wmo; Jeugd kan; een ander domein niet', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await trx.insertInto('team').values({ id: ID, naam: 'Proef' }).execute();
      await trx
        .insertInto('team')
        .values({ id: `${ID}-j`, naam: 'Proef Jeugd', domein: 'jeugd' })
        .execute();
      const rijen = await trx.selectFrom('team').select(['id', 'domein']).where('id', 'like', `${ID}%`).execute();
      expect(rijen.sort((a, b) => a.id.localeCompare(b.id))).toEqual([
        { id: ID, domein: 'wmo' },
        { id: `${ID}-j`, domein: 'jeugd' },
      ]);
      const fout = await foutVan(trx, () =>
        trx
          .insertInto('team')
          .values({ id: `${ID}-x`, naam: 'Proef', domein: 'inkomen' })
          .execute(),
      );
      expect(fout).toContain('team_domein_geldig');
    });
  });

  it('het domein verandert niet, ook niet door de beheerrol of het teambeheer; de naam wel', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await trx.insertInto('team').values({ id: ID, naam: 'Proef' }).execute();
      const wijzig = () => sql`update team set domein = 'jeugd' where id = ${ID}`.execute(trx);
      expect(await foutVan(trx, wijzig)).toContain('het domein van een team verandert niet');

      await sql`set local role teambeheer_vlietdorp`.execute(trx);
      await sql`select set_config('uitvoeringsplatform.actor', 'proef', true),
        set_config('uitvoeringsplatform.doel', 'toegang inrichten', true)`.execute(trx);
      expect(await foutVan(trx, wijzig)).toContain('het domein van een team verandert niet');
      await trx.updateTable('team').set({ naam: 'Proef anders' }).where('id', '=', ID).execute();
    });
  });

  it('up mag twee keer; down mag twee keer, en weigert zolang er een team van een ander domein is', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0044.up(trx);
      await m0044.up(trx);
      await trx
        .insertInto('team')
        .values({ id: `${ID}-j`, naam: 'Proef Jeugd', domein: 'jeugd' })
        .execute();
      expect(await foutVan(trx, () => m0044.down(trx))).toContain('teams van een ander domein');
      // Een andere test kan een Jeugdteam met aanvragen hebben achtergelaten (LES-0011); alleen binnen deze transactie weg.
      await sql`delete from teamlid where rol like 'jeugd%'`.execute(trx);
      await sql`truncate jeugddocumentvrijgave, jeugddocument, jeugdbeoordeling, jeugdblokkade, jeugdandereouder, jeugdoppakking, jeugdtoewijzing, jeugdbevoegdheid, jeugdbetrokkenheid, jeugdaanvraag`.execute(
        trx,
      );
      await sql`update gemeente_instelling set jeugdteam = null`.execute(trx);
      await sql`delete from team where domein <> 'wmo'`.execute(trx);
      await m0044.down(trx);
      await m0044.down(trx);
      expect(await foutVan(trx, () => sql`select domein from team limit 1`.execute(trx))).toContain('domein');
      await m0044.up(trx);
    });
  });
});
