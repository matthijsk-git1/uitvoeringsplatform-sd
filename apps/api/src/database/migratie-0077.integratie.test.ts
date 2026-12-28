import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0077 from './migraties/0077-geschiedenis-van-een-team.js';
import type { Schema } from './schema.js';

// Migratie 0077 (R-023; ADR-0035, aanvulling 2026-12-25; AUD-075): het beheer leest wat er aan een team veranderde via één view, en nog
// steeds niets van de geschiedenis zelf. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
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

/** Wie wat mag met de view en de geschiedenis eronder. */
async function rechten(trx: Transaction<Schema>): Promise<string[]> {
  const { rows } = await sql<{ recht: string }>`
    select r.rolname || ' ' || c.relname || ' ' || p as recht
    from pg_roles r, pg_class c, unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) p
    where r.rolname like '%\_vlietdorp' and c.relnamespace = 'public'::regnamespace
      and c.relname in ('teamwijziging', 'team_geschiedenis', 'teamlid_geschiedenis', 'inrichting_geschiedenis')
      and has_table_privilege(r.rolname, c.oid, p)
    order by 1`.execute(trx);
  return rows.map((r) => r.recht);
}

const wijzigingen = async (trx: Transaction<Schema>, team: string) =>
  (
    await trx
      .selectFrom('teamwijziging')
      .selectAll()
      .where('team', '=', team)
      .orderBy('tijdstip')
      .orderBy('id')
      .execute()
  ).map(({ soort, naam_oud, naam, medewerker, rol, actortype }) => [soort, naam_oud, naam, medewerker, rol, actortype]);

describe('migratie 0077: het beheer leest de wijzigingen van een team', () => {
  it('alleen de view, alleen lezen en alleen de rol van het beheer; up en down mogen twee keer', async () => {
    await inTransactie(async (trx) => {
      const met = ['teambeheer_vlietdorp teamwijziging SELECT'];
      expect(await rechten(trx)).toEqual(met);
      await m0077.up(trx);
      expect(await rechten(trx)).toEqual(met);
      await m0077.down(trx);
      await m0077.down(trx);
      expect(await rechten(trx)).toEqual([]);
      await m0077.up(trx);
      expect(await rechten(trx)).toEqual(met);
    });
  });

  it('een andere keuze van het ontvangende team staat bij beide teams; de rest van de inrichting nergens', async () => {
    await inTransactie(async (trx) => {
      const [oud, nieuw] = ['T-0077-OUD', 'T-0077-NIEUW'];
      await trx
        .insertInto('team')
        .values([
          { id: oud, naam: 'Oud' },
          { id: nieuw, naam: 'Nieuw' },
        ])
        .execute();
      await trx.insertInto('teamlid').values({ team: oud, medewerker: 'u-0077', rol: 'teamleider' }).execute();
      await trx.updateTable('gemeente_instelling').set({ wmo_team: oud }).execute();
      await trx.updateTable('gemeente_instelling').set({ wmo_team: nieuw }).execute();
      const voor = await sql<{ n: number }>`select count(*)::int as n from teamwijziging`.execute(trx);
      // Een wijziging van iets anders in dezelfde tabel.
      await sql`update gemeente_instelling set gemeentecode = case gemeentecode when '9999' then '9998' else '9999' end`.execute(
        trx,
      );
      const na = await sql<{ n: number }>`select count(*)::int as n from teamwijziging`.execute(trx);
      expect(na.rows).toEqual(voor.rows);

      await trx.updateTable('team').set({ naam: 'Oudste' }).where('id', '=', oud).execute();
      await trx.deleteFrom('teamlid').where('team', '=', oud).execute();
      const leeg = [null, null, null, null, 'beheer'];
      expect((await wijzigingen(trx, oud)).sort()).toEqual(
        [
          ['team aangemaakt', null, 'Oud', null, null, 'beheer'],
          ['lid toegevoegd', null, null, 'u-0077', 'teamleider', 'beheer'],
          ['nieuwe zaken hier', ...leeg],
          ['nieuwe zaken elders', ...leeg],
          ['naam gewijzigd', 'Oud', 'Oudste', null, null, 'beheer'],
          ['lidmaatschap beeindigd', null, null, 'u-0077', 'teamleider', 'beheer'],
        ].sort(),
      );
      expect((await wijzigingen(trx, nieuw)).map(([soort]) => soort).sort()).toEqual([
        'nieuwe zaken hier',
        'team aangemaakt',
      ]);
    });
  });

  it('een team van vóór de geschiedenis heeft geen wijzigingen, en houdt bij een andere naam de naam ervoor', async () => {
    await inTransactie(async (trx) => {
      const [eerst] = await trx
        .selectFrom('team_geschiedenis')
        .select(['team', 'naam'])
        .where('soort', '=', 'beginstand')
        .execute();
      if (!eerst)
        throw new Error('geen team met een beginstand; migratie 0026 maakt er altijd een voor het standaardteam');
      const eerder = (await wijzigingen(trx, eerst.team)).length;
      const nu = await trx.selectFrom('team').select('naam').where('id', '=', eerst.team).executeTakeFirstOrThrow();
      await trx.updateTable('team').set({ naam: 'Naam-0077' }).where('id', '=', eerst.team).execute();
      const alle = await wijzigingen(trx, eerst.team);
      expect(alle).toHaveLength(eerder + 1);
      expect(alle).toContainEqual(['naam gewijzigd', nu.naam, 'Naam-0077', null, null, 'beheer']);
    });
  });
});
