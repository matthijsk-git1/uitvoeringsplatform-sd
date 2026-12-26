import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0087 from './migraties/0087-inkomen-rollen-in-een-team.js';
import type { Schema } from './schema.js';

// Migratie 0087 (R-072 van inkomen; ADR-0042, aanvulling 2026-12-26; AUD-104): teams van Inkomen. Dat de database dezelfde rollen per domein kent
// als de code, toetst `migratie-0079.integratie.test.ts`. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const inTransactie = async (werk: (trx: Transaction<Schema>) => Promise<void>) =>
  expect(
    db.transaction().execute(async (trx) => {
      await werk(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);

const maakTeam = (trx: Transaction<Schema>, id: string, domein: string) =>
  trx.insertInto('team').values({ id, naam: 'Proef', domein }).execute();

/** De fout van een opdracht, binnen een savepoint; leeg als het lukt. */
async function fout(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const uitkomst = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return uitkomst;
}

const kies = (trx: Transaction<Schema>, team: string | null) =>
  trx.updateTable('gemeente_instelling').set({ inkomensteam: team }).execute();

describe('migratie 0087: teams van Inkomen', () => {
  it.each(['inkomensbesluitvormer', 'uitkeringsadministrateur'])(
    'een %s zit in geen enkel team, ook niet van Inkomen',
    async (rol) => {
      await inTransactie(async (trx) => {
        await maakTeam(trx, 'inkomen-0087', 'inkomen');
        const lid = () =>
          trx.insertInto('teamlid').values({ team: 'inkomen-0087', medewerker: 'proef-0087', rol }).execute();
        expect(await fout(trx, lid)).toContain('hoort bij geen domein');
      });
    },
  );

  it('nieuwe aanvragen gaan alleen naar een team van Inkomen', async () => {
    await inTransactie(async (trx) => {
      await maakTeam(trx, 'inkomen-0087', 'inkomen');
      await maakTeam(trx, 'jeugd-0087', 'jeugd');
      expect(await fout(trx, () => kies(trx, 'jeugd-0087'))).toContain('wijst alleen naar een team van Inkomen');
      expect(await fout(trx, () => kies(trx, 'standaard'))).toContain('wijst alleen naar een team van Inkomen');
      expect(await fout(trx, () => kies(trx, 'inkomen-0087'))).toBe('');
      expect(await fout(trx, () => kies(trx, null))).toBe('');
    });
  });

  it('het beheer kiest dat team en ziet de keuze terug; de app-rol kiest niet', async () => {
    await inTransactie(async (trx) => {
      await maakTeam(trx, 'inkomen-0087', 'inkomen');
      await sql`set local role app_vlietdorp`.execute(trx);
      expect(await fout(trx, () => kies(trx, 'inkomen-0087'))).toContain('permission denied');
      await sql`set local role teambeheer_vlietdorp`.execute(trx);
      await sql`select set_config('uitvoeringsplatform.actor', 'beheerder-0087', true),
        set_config('uitvoeringsplatform.doel', 'inrichting beheren', true)`.execute(trx);
      await kies(trx, 'inkomen-0087');
      const gezien = await trx
        .selectFrom('teamwijziging')
        .select(['soort', 'actor'])
        .where('team', '=', 'inkomen-0087')
        .where('soort', '=', 'nieuwe zaken hier')
        .execute();
      expect(gezien).toEqual([{ soort: 'nieuwe zaken hier', actor: 'beheerder-0087' }]);
    });
  });

  it('kan nog een keer, en terug; terug niet zolang er een team van Inkomen is', async () => {
    await inTransactie(async (trx) => {
      await kies(trx, null);
      await sql`delete from teamlid where team in (select id from team where domein = 'inkomen')`.execute(trx);
      await sql`delete from team where domein = 'inkomen'`.execute(trx);
      await m0087.up(trx);
      await maakTeam(trx, 'inkomen-0087', 'inkomen');
      expect(await fout(trx, () => m0087.down(trx))).toContain('team_domein_geldig');
      await sql`delete from team where id = 'inkomen-0087'`.execute(trx);
      await m0087.down(trx);
      await m0087.down(trx);
      expect(await fout(trx, () => maakTeam(trx, 'inkomen-0087', 'inkomen'))).toContain('team_domein_geldig');
      await m0087.up(trx);
      await maakTeam(trx, 'inkomen-0087', 'inkomen');
    });
  });
});
