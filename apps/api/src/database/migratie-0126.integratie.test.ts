import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import { wijkteamTerug } from '../testhulp/wijkteam-terug.testhulp.js';
import * as m0126 from './migraties/0126-wijk-bij-team.js';
import type { Schema } from './schema.js';

// Migratie 0126 (R-082; ADR-0027, aanvulling 2026-12-29): een wijk hoort bij een team, en de verdeelregel op wijk vervalt. Als beheerrol in een transactie
// die altijd teruggaat (LES-0011). Synthetisch.
const ROLLEN = ['app', 'inkomen', 'teambeheer', 'ketenverzender', 'vernietiger', 'kennisgever', 'betaler'];
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-${run}`;
const TEAM = id('team');
const WIJK = '0518Z3';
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
      await trx
        .insertInto('team')
        .values([
          { id: TEAM, naam: 'Proefteam wijk' },
          { id: id('jeugd'), naam: 'Proefteam Jeugd', domein: 'jeugd' },
        ])
        .execute();
      await werk(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);

async function fout(trx: Transaction<Schema>, stap: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const uitkomst = await stap().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return uitkomst;
}

const dag = async (trx: Transaction<Schema>, erbij: number) =>
  (
    await sql<{
      dag: string;
    }>`select ((now() at time zone 'Europe/Amsterdam')::date + ${erbij}::int)::text as dag`.execute(trx)
  ).rows[0]?.dag ?? '';

const koppel = async (trx: Transaction<Schema>, team: string | null, deel: object = {}) =>
  Number(
    (
      await trx
        .insertInto('wijkteam')
        .values({ wijkcode: WIJK, team, ...deel })
        .returning('id')
        .executeTakeFirstOrThrow()
    ).id,
  );

const alsBeheer = async (trx: Transaction<Schema>) => {
  await sql`select set_config('uitvoeringsplatform.actor', 'beheerder-0126', true),
    set_config('uitvoeringsplatform.doel', 'inrichting beheren', true)`.execute(trx);
  await sql`set local role teambeheer_vlietdorp`.execute(trx);
};

describe('migratie 0126: een wijk hoort bij een team', () => {
  it('de rechten: de app-rol leest, het beheer voegt toe, en niemand wijzigt of verwijdert', async () => {
    const { rows } = await sql<{ recht: string }>`
      select r || ' ' || t || ' ' || p collate "C" as recht from unnest(${sql.val(ROLLEN)}::text[]) r,
        unnest(array['wijk', 'wijktabel', 'adreswijk', 'wijkteam', 'wijkteam_wijziging']) t,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where has_table_privilege(r || '_vlietdorp', t, p) order by 1`.execute(db);
    // De beheerder ziet de namen van de wijken, niet welk adres erin ligt.
    expect(rows.map((r) => r.recht)).toEqual([
      'app adreswijk SELECT',
      'app wijk SELECT',
      'app wijktabel SELECT',
      'app wijkteam SELECT',
      'teambeheer wijk SELECT',
      'teambeheer wijktabel SELECT',
      'teambeheer wijkteam SELECT',
      'teambeheer wijkteam_wijziging SELECT',
    ]);
    const kolommen = await sql<{ recht: string }>`
      select r || ' ' || a.attname || ' ' || p collate "C" as recht from unnest(${sql.val(ROLLEN)}::text[]) r, pg_attribute a,
        unnest(array['INSERT', 'UPDATE']) p
      where a.attrelid = 'wijkteam'::regclass and a.attnum > 0 and has_column_privilege(r || '_vlietdorp', a.attrelid, a.attnum, p)
      order by 1`.execute(db);
    expect(kolommen.rows.map((r) => r.recht)).toEqual(
      ['geldt_van', 'ingetrokken', 'team', 'wijkcode'].map((k) => `teambeheer ${k} INSERT`),
    );
  });

  it('een vastlegging gaat vandaag of later in, voor een team van de Wmo, en verandert daarna nooit', async () => {
    await inTransactie(async (trx) => {
      const [gisteren, vandaag, morgen] = [await dag(trx, -1), await dag(trx, 0), await dag(trx, 1)];
      const poging = (team: string | null, deel: object = {}) => fout(trx, () => koppel(trx, team, deel));
      expect(await poging(TEAM)).toBe('');
      expect(await poging(null, { geldt_van: vandaag })).toBe('');
      expect(await poging(TEAM, { geldt_van: gisteren })).toContain('niet_met_terugwerkende_kracht');
      expect(await poging(null, { geldt_van: morgen, ingetrokken: true })).toBe('');
      expect(await poging(null, { geldt_van: vandaag, ingetrokken: true })).toContain('intrekken_vooraf');
      expect(await poging(TEAM, { geldt_van: morgen, ingetrokken: true })).toContain('intrekken_vooraf');
      expect(await poging(TEAM, { wijkcode: 'W-NOORD' })).toContain('wijkcode_geldig');
      for (const team of [id('jeugd'), 'bestaat-niet']) expect(await poging(team)).toContain('geen team van de Wmo');

      await koppel(trx, TEAM);
      for (const opdracht of [sql`update wijkteam set team = null`, sql`delete from wijkteam`])
        expect(await fout(trx, () => opdracht.execute(trx))).toContain('een wijziging is een nieuwe rij');
    });
  });

  it('het beheer koppelt alleen aan een team met een teamleider, en staat als actor in de geschiedenis en de audit', async () => {
    await inTransactie(async (trx) => {
      await sql`savepoint zonder`.execute(trx);
      await alsBeheer(trx);
      expect(await fout(trx, () => koppel(trx, TEAM))).toContain('heeft geen teamleider');
      await sql`rollback to savepoint zonder`.execute(trx);

      await trx
        .insertInto('teamlid')
        .values({ team: TEAM, medewerker: id('tl'), rol: 'teamleider' })
        .execute();
      await alsBeheer(trx);
      const nummer = await koppel(trx, TEAM);
      expect(
        await trx
          .selectFrom('wijkteam_wijziging')
          .select(['wijkcode', 'team', 'actor', 'actortype'])
          .where('id', '=', String(nummer))
          .execute(),
      ).toEqual([{ wijkcode: WIJK, team: TEAM, actor: 'beheerder-0126', actortype: 'medewerker' }]);
      await sql`reset role`.execute(trx);
      expect(
        await trx
          .selectFrom('audit')
          .select(['actor', 'handeling', 'doel'])
          .where('objecttype', '=', 'wijkteam')
          .where('object_id', '=', `${WIJK}/${String(nummer)}`)
          .execute(),
      ).toEqual([{ actor: 'beheerder-0126', handeling: 'toevoegen', doel: 'inrichting beheren' }]);
    });
  });

  it('welke vastlegging het team van een melding koos, komt er één keer bij, tegelijk met de wijk', async () => {
    await inTransactie(async (trx) => {
      const nummer = await koppel(trx, TEAM);
      const melding = async (naam: string) => {
        await trx
          .insertInto('melding')
          .values({ id: id(naam), meldingsdatum: '2026-12-01', team: 'standaard' })
          .execute();
        return id(naam);
      };
      const zet = (m: string, waarden: object) => trx.updateTable('melding').set(waarden).where('id', '=', m).execute();
      const gevonden = { wijkcode: WIJK, wijkuitkomst: 'gevonden' };
      const met = await melding('met');
      await zet(met, { ...gevonden, wijkteam: nummer });
      expect(await fout(trx, () => zet(met, { wijkteam: null }))).not.toBe('');
      const zonder = await melding('zonder');
      await zet(zonder, gevonden);
      expect(await fout(trx, () => zet(zonder, { wijkteam: nummer }))).not.toBe('');
      const onbekend = await melding('onbekend');
      expect(await fout(trx, () => zet(onbekend, { wijkuitkomst: 'geen adres', wijkteam: nummer }))).toContain(
        'melding_wijkteam_bij_wijk',
      );
    });
  });

  it('een team dat op wijk verdeelt, stopt daarmee; een geplande regel op wijk gaat niet in; en nieuw kan het niet meer', async () => {
    await inTransactie(async (trx) => {
      await wijkteamTerug(trx);
      const [vandaag, morgen, later] = [await dag(trx, 0), await dag(trx, 1), await dag(trx, 9)];
      const teams = ['altijd', 'gepland', 'aantal'].map(id);
      await trx
        .insertInto('team')
        .values(teams.map((t) => ({ id: t, naam: 'Proefteam' })))
        .execute();
      const regel = (team: string, versie: number, soort: string, geldt_van: string | null = null) => ({
        id: id(`VR-${team}`),
        versie,
        team: id(team),
        soort,
        geldt_van,
      });
      await trx
        .insertInto('verdeelregel')
        .values([
          regel('altijd', 1, 'wijk'),
          regel('gepland', 1, 'geen'),
          regel('gepland', 2, 'wijk', vandaag),
          regel('gepland', 3, 'wijk', morgen),
          regel('gepland', 4, 'caseload', later),
          regel('aantal', 1, 'caseload'),
        ])
        .execute();
      await m0126.up(trx);
      await m0126.up(trx);

      const { rows } = await sql`select team, versie, soort, geldt_van::text, ingetrokken from verdeelregel
        where team in (${sql.join(teams)}) and soort <> 'wijk' order by team, versie`.execute(trx);
      const verwacht = (
        team: string,
        versie: number,
        soort: string,
        geldt_van: string | null,
        ingetrokken = false,
      ) => ({
        team: id(team),
        versie,
        soort,
        geldt_van,
        ingetrokken,
      });
      expect(rows).toEqual(
        expect.arrayContaining([
          verwacht('aantal', 1, 'caseload', null),
          verwacht('altijd', 2, 'geen', null),
          verwacht('gepland', 4, 'caseload', later),
        ]),
      );
      expect(rows).toHaveLength(6);
      // Welke van de twee eerst komt, maakt niet uit: ze gaan over een andere dag.
      const erbij = (rows as { versie: number }[]).filter((r) => r.versie > 4).map((r) => ({ ...r, versie: 0 }));
      expect(erbij).toEqual(
        expect.arrayContaining([verwacht('gepland', 0, 'geen', vandaag), verwacht('gepland', 0, 'geen', morgen, true)]),
      );
      expect(
        await fout(trx, () =>
          trx
            .insertInto('verdeelregel')
            .values(regel('aantal', 2, 'wijk'))
            .execute(),
        ),
      ).toContain('een wijk hoort bij een team');
    });
  });

  it('terug weigert zolang een wijk een team heeft; zonder mag het, twee keer, en daarna weer op', async () => {
    await inTransactie(async (trx) => {
      await wijkteamTerug(trx);
      await m0126.down(trx);
      await m0126.up(trx);
      await m0126.up(trx);
      await koppel(trx, TEAM);
      expect(await fout(trx, () => m0126.down(trx))).toContain('er hoort een wijk bij een team');
      await koppel(trx, null);
      expect(await fout(trx, () => m0126.down(trx))).toBe('');
    });
  });
});
