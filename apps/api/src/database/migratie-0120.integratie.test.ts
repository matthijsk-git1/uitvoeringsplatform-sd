import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0120 from './migraties/0120-verdeelregel-met-ingangsdag.js';
import type { Schema } from './schema.js';

// Migratie 0120 (R-076; ADR-0052, aanvulling 2026-12-29): de verdeelregel met een ingangsdag. Als beheerrol in een transactie die altijd teruggaat
// (LES-0011), op een eigen team. Synthetisch.
const ROLLEN = ['app', 'inkomen', 'teambeheer', 'ketenverzender', 'vernietiger', 'kennisgever', 'betaler'];
const run = randomUUID().slice(0, 8);
const TEAM = `team-${run}`;
const REGEL = `VR-${run}`;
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
      // Een andere test kan voor zijn eigen team iets hebben gepland (LES-0011).
      await sql`delete from verdeelregel where geldt_van > now()`.execute(trx);
      await trx.insertInto('team').values({ id: TEAM, naam: 'Proefteam ingangsdag' }).execute();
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

async function dag(trx: Transaction<Schema>, erbij: number): Promise<string> {
  const { rows } = await sql<{ dag: string }>`
    select ((now() at time zone 'Europe/Amsterdam')::date + ${erbij}::int)::text as dag`.execute(trx);
  return rows[0]?.dag ?? '';
}

const voegToe = (
  trx: Transaction<Schema>,
  versie: number,
  soort: string,
  geldtVan: string | null = null,
  ingetrokken = false,
) =>
  trx
    .insertInto('verdeelregel')
    .values({ id: REGEL, versie, team: TEAM, soort, geldt_van: geldtVan, ingetrokken })
    .execute();

const alsBeheer = async (trx: Transaction<Schema>) => {
  await sql`select set_config('uitvoeringsplatform.actor', 'beheerder-0120', true),
    set_config('uitvoeringsplatform.doel', 'inrichting beheren', true)`.execute(trx);
  await sql`set local role teambeheer_vlietdorp`.execute(trx);
};

/** De versies na Terug: alleen de hoogste telt dan nog. */
const hoogste = async (trx: Transaction<Schema>) =>
  (
    await sql<{ versie: number; soort: string }>`
      select versie, soort from verdeelregel where team = ${TEAM} order by versie desc limit 1`.execute(trx)
  ).rows[0];

describe('migratie 0120: de verdeelregel met een ingangsdag', () => {
  it('up en down mogen twee keer; wat er stond, geldt vanaf het begin', async () => {
    await inTransactie(async (trx) => {
      await voegToe(trx, 1, 'caseload');
      await m0120.down(trx);
      await m0120.down(trx);
      expect(await hoogste(trx)).toEqual({ versie: 1, soort: 'caseload' });
      await m0120.up(trx);
      await m0120.up(trx);
      expect(
        await trx.selectFrom('verdeelregel').select(['geldt_van', 'ingetrokken']).where('team', '=', TEAM).execute(),
      ).toEqual([{ geldt_van: null, ingetrokken: false }]);
    });
  });

  it('terug laat gelden wat er vandaag geldt, met de wijken; staat er iets gepland, dan weigert terug', async () => {
    await inTransactie(async (trx) => {
      const morgen = await dag(trx, 1);
      await voegToe(trx, 1, 'wijk');
      await trx
        .insertInto('verdeelregel_wijk')
        .values({ regel: REGEL, versie: 1, wijkcode: 'W-NOORD', consulent: 'c-1' })
        .execute();
      await voegToe(trx, 2, 'caseload', morgen);
      expect(await fout(trx, () => m0120.down(trx))).toContain('er staat een verdeelregel gepland');

      await voegToe(trx, 3, 'geen', morgen, true);
      await m0120.down(trx);
      expect(await hoogste(trx)).toEqual({ versie: 4, soort: 'wijk' });
      expect(
        await trx
          .selectFrom('verdeelregel_wijk')
          .select(['versie', 'wijkcode', 'consulent'])
          .where('regel', '=', REGEL)
          .orderBy('versie')
          .execute(),
      ).toEqual([1, 4].map((versie) => ({ versie, wijkcode: 'W-NOORD', consulent: 'c-1' })));
    });
  });

  it('terug bij een team waarvan alleen iets is ingetrokken: dan geldt er niets', async () => {
    await inTransactie(async (trx) => {
      const morgen = await dag(trx, 1);
      await voegToe(trx, 1, 'caseload', morgen);
      await voegToe(trx, 2, 'geen', morgen, true);
      await m0120.down(trx);
      expect(await hoogste(trx)).toEqual({ versie: 3, soort: 'geen' });
    });
  });

  it('de ingangsdag ligt nooit in het verleden, en intrekken kan alleen vooraf', async () => {
    await inTransactie(async (trx) => {
      const [gisteren, vandaag, morgen] = [await dag(trx, -1), await dag(trx, 0), await dag(trx, 1)];
      const poging = (...rij: [string, string | null, boolean?]) => fout(trx, () => voegToe(trx, 1, ...rij));
      expect(await poging('caseload', gisteren)).toContain('niet_met_terugwerkende_kracht');
      expect(await poging('caseload', vandaag)).toBe('');
      expect(await poging('geen', vandaag, true)).toContain('intrekken_vooraf');
      expect(await poging('geen', null, true)).toContain('intrekken_vooraf');
      expect(await poging('caseload', morgen, true)).toContain('intrekken_vooraf');
      expect(await poging('geen', morgen, true)).toBe('');
    });
  });

  it('het beheer voegt toe met een ingangsdag, niet op wijk, en verandert of verwijdert niets', async () => {
    await inTransactie(async (trx) => {
      const vandaag = await dag(trx, 0);
      await voegToe(trx, 1, 'wijk');
      await alsBeheer(trx);
      expect(await fout(trx, () => voegToe(trx, 2, 'caseload'))).toContain('heeft een ingangsdag');
      expect(await fout(trx, () => voegToe(trx, 2, 'wijk', vandaag))).toContain('op wijk is nog niet te kiezen');
      for (const opdracht of [
        sql`update verdeelregel set soort = 'geen' where team = ${TEAM}`,
        sql`delete from verdeelregel where team = ${TEAM}`,
        sql`insert into verdeelregel (id, versie, team, soort, geldt_van, vastgelegd_op)
          values (${REGEL}, 2, ${TEAM}, 'geen', ${vandaag}, '2020-01-01')`,
        sql`insert into verdeelregel_wijk values (${REGEL}, 1, 'W-NOORD', 'c-1')`,
        sql`select 1 from afwezigheid`,
        sql`select 1 from inrichting_geschiedenis`,
        sql`select 1 from toewijzing`,
      ]) {
        expect(await fout(trx, () => opdracht.execute(trx))).toContain('permission denied');
      }

      await voegToe(trx, 2, 'caseload', vandaag);
      expect(
        await trx
          .selectFrom('verdeelregel_wijziging')
          .select(['actor', 'actortype', 'soort', 'verdeling', 'geldt_van', 'ingetrokken'])
          .where('team', '=', TEAM)
          .orderBy('id', 'desc')
          .limit(1)
          .execute(),
      ).toEqual([
        {
          actor: 'beheerder-0120',
          actortype: 'medewerker',
          soort: 'toevoegen',
          verdeling: 'caseload',
          geldt_van: vandaag,
          ingetrokken: false,
        },
      ]);
      await sql`reset role`.execute(trx);
      expect(
        await trx
          .selectFrom('audit')
          .select(['actor', 'handeling', 'doel'])
          .where('objecttype', '=', 'verdeelregel')
          .where('object_id', '=', `${REGEL}/2`)
          .execute(),
      ).toEqual([{ actor: 'beheerder-0120', handeling: 'toevoegen', doel: 'inrichting beheren' }]);
    });
  });

  it('de views en de functie zijn alleen voor het beheer; de andere rollen lezen hooguit de regel', async () => {
    await inTransactie(async (trx) => {
      const { rows } = await sql<{ recht: string }>`
        select r || ' ' || t || ' ' || p collate "C" as recht from unnest(${sql.val(ROLLEN)}::text[]) r,
          unnest(array['verdeelregel', 'verdeelregel_wijziging', 'onverdeelde_melding']) t,
          unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
        where has_table_privilege(r || '_vlietdorp', t, p) order by 1`.execute(trx);
      expect(rows.map((r) => r.recht)).toEqual([
        'app verdeelregel SELECT',
        'teambeheer onverdeelde_melding SELECT',
        'teambeheer verdeelregel SELECT',
        'teambeheer verdeelregel_wijziging SELECT',
      ]);
      const mag = await sql<{ rol: string }>`
        select r as rol from unnest(${sql.val(ROLLEN)}::text[]) r
        where has_function_privilege(r || '_vlietdorp', 'verdeelbezetting(text, date)', 'EXECUTE')`.execute(trx);
      expect(mag.rows).toEqual([{ rol: 'teambeheer' }]);
    });
  });

  it('de bezetting geeft alleen aantallen, op de gevraagde dag: wie nooit inlogde, telt niet ook als afwezig', async () => {
    await inTransactie(async (trx) => {
      const [vandaag, morgen, later] = [await dag(trx, 0), await dag(trx, 1), await dag(trx, 9)];
      const m = (naam: string) => `${naam}-${run}`;
      await trx
        .insertInto('teamlid')
        .values([
          ...['c-1', 'c-2', 'c-3', 'c-4'].map((c) => ({ team: TEAM, medewerker: m(c), rol: 'consulent' })),
          { team: TEAM, medewerker: m('tl'), rol: 'teamleider' },
        ])
        .execute();
      await trx
        .insertInto('ooit_ingelogd')
        .values(['c-1', 'c-2', 'c-3', 'tl'].map((c) => ({ medewerker: m(c) })))
        .execute();
      await trx
        .insertInto('afwezigheid')
        .values([
          { medewerker: m('c-2'), van: vandaag, tot_en_met: morgen },
          { medewerker: m('c-3'), van: morgen, tot_en_met: null },
          { medewerker: m('c-4'), van: vandaag, tot_en_met: null },
        ])
        .execute();
      await alsBeheer(trx);
      const bezetting = async (op: string) =>
        (await sql`select * from verdeelbezetting(${TEAM}, ${op}::date)`.execute(trx)).rows;
      expect(await bezetting(vandaag)).toEqual([{ doen_mee: 2, afwezig: 1, nooit_ingelogd: 1 }]);
      expect(await bezetting(morgen)).toEqual([{ doen_mee: 1, afwezig: 2, nooit_ingelogd: 1 }]);
      expect(await bezetting(later)).toEqual([{ doen_mee: 2, afwezig: 1, nooit_ingelogd: 1 }]);
    });
  });

  it('per team telt wat het systeem nog verdeelt, apart van wat de teamleider toewijst', async () => {
    await inTransactie(async (trx) => {
      const melding = (id: string, anders: object = {}) => ({
        id: `${id}-${run}`,
        meldingsdatum: '2026-12-28',
        ontvangen_op: '2026-12-28T09:00:00Z',
        team: TEAM,
        ...anders,
      });
      await trx
        .insertInto('melding')
        .values([
          melding('m-1'),
          melding('m-2'),
          melding('m-toegewezen', { toegewezen_aan: 'c-1' }),
          melding('m-afgerond', { status: 'afgerond' }),
          melding('m-niemand'),
          melding('m-zonder-ontvangst', { ontvangen_op: null }),
        ])
        .execute();
      await sql`insert into toewijzing (melding, consulent, tijdstip, soort, verdeelregel, verdeelregel_versie, geen_consulent_reden, actor)
        values (${`m-niemand-${run}`}, null, now(), 'verdeelregel', ${REGEL}, 1, 'niemand beschikbaar', 'verdelen')`.execute(
        trx,
      );
      await alsBeheer(trx);
      expect(
        await trx
          .selectFrom('onverdeelde_melding')
          .select(['te_verdelen', 'voor_teamleider'])
          .where('team', '=', TEAM)
          .execute(),
      ).toEqual([{ te_verdelen: 2, voor_teamleider: 2 }]);
    });
  });
});
