import 'reflect-metadata';
import { type INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { pasInstellingenToe } from '../../../app-instellingen.js';
import { AuthenticatieModule } from '../../../authenticatie/authenticatie.module.js';
import { leesAuthenticatieConfiguratie } from '../../../authenticatie/configuratie.js';
import {
  AUDIENCE,
  KEYCLOAK_URL,
  maakTestSleutels,
  maakToken,
  type TestSleutels,
} from '../../../authenticatie/sleutels.testhulp.js';
import { TokenControle } from '../../../authenticatie/token-controle.js';
import { parseGemeente } from '../../../gemeente/gemeente.js';
import { LogModule } from '../../../log/log.module.js';
import { TESTBSN_A } from '../../../testhulp/bsn.testhulp.js';
import { GeheugenJeugdwerk, jeugdaanvraag } from '../../application/geheugen-jeugdwerk.testhulp.js';
import { GezagBehandelen } from '../../application/gezag-behandelen.js';
import { JeugdwerkVerdelen } from '../../application/jeugdwerk-verdelen.js';
import { JeugdzakenBehandelen } from '../../application/jeugdzaken-behandelen.js';
import { JeugdWerkplekController } from './jeugd-werkplek.controller.js';

// De routes van Jeugd in de werkplek over HTTP (R-041 in docs/context/jeugd/regels.md), met de echte guards en
// tokencontrole en de opslag in het geheugen. Elke route met elke rol (V-J21; dreigingsmodel `jeugd.md` JG-I6): de Wmo
// krijgt op een nummer precies het antwoord van "bestaat niet", en op een lijst 403.
const namen = ['vlietdorp', 'heuvelstad'];
const gemeenten = namen.map((g) => parseGemeente(g, namen));
const NU = '2027-02-22T10:00:00.000Z';
let opslag = new GeheugenJeugdwerk();
const transacties: Pick<GeheugenJeugdwerk, 'binnen'> = { binnen: (gemeente, werk) => opslag.binnen(gemeente, werk) };

@Module({
  controllers: [JeugdWerkplekController],
  providers: [
    { provide: JeugdzakenBehandelen, useValue: new JeugdzakenBehandelen(transacties, () => NU) },
    { provide: JeugdwerkVerdelen, useValue: new JeugdwerkVerdelen(transacties, () => NU) },
    { provide: GezagBehandelen, useValue: new GezagBehandelen(transacties, () => NU) },
  ],
})
class TestModule {}

let sleutels: TestSleutels;
let app: INestApplication;
let basis: string;

beforeAll(async () => {
  sleutels = await maakTestSleutels(namen);
  const controle = new TokenControle(
    leesAuthenticatieConfiguratie({ KEYCLOAK_URL, API_AUDIENCE: AUDIENCE }, gemeenten),
    sleutels.bron,
  );
  const module = await Test.createTestingModule({ imports: [LogModule, AuthenticatieModule, TestModule] })
    .overrideProvider(TokenControle)
    .useValue(controle)
    .compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
});
afterAll(async () => {
  await app?.close();
});
beforeEach(() => {
  opslag = new GeheugenJeugdwerk();
  opslag.teams = [
    {
      gemeente: 'vlietdorp',
      id: 'jeugd',
      naam: 'Team Jeugd',
      leiders: ['u-joost'],
      consulenten: ['u-jasmijn', 'u-jelle'],
    },
  ];
  opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag: jeugdaanvraag('JA-1') }];
});

const token = (sub: string, rollen: string[], realm = 'vlietdorp') =>
  maakToken(sleutels, { realm, sub, rollen, ...(rollen.includes('inwoner') && { bsn: TESTBSN_A }) });
const joost = () => token('u-joost', ['jeugdteamleider']);
const jasmijn = () => token('u-jasmijn', ['jeugdconsulent']);

async function vraag(methode: string, pad: string, bearer?: string, body?: unknown) {
  const antwoord = await fetch(`${basis}/jeugd${pad}`, {
    method: methode,
    headers: {
      ...(bearer !== undefined && { authorization: `Bearer ${bearer}` }),
      ...(body !== undefined && { 'content-type': 'application/json' }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  return { status: antwoord.status, body: (await antwoord.json()) as unknown, kop: antwoord.headers };
}

const EERSTE = { van: null, naar: 'u-jasmijn' };
const OP_EEN_AANVRAAG: [string, string, unknown?][] = [
  ['GET', ''],
  ['POST', '/oppakken'],
  ['POST', '/toewijzen', { van: 'u-jasmijn', naar: 'u-jelle', reden: 'afwezig' }],
  ['POST', '/andere-ouder', { uitkomst: 'bezwaar', dag: '2027-02-10', manier: 'telefoon' }],
  ['POST', '/blokkade', { reden: 'uitspraak nog niet in de bron' }],
  ['POST', '/blokkade/opheffen'],
];
const ROUTES: [string, string, unknown?][] = [
  ['GET', '/werkvoorraad'],
  ['GET', '/teams'],
  ...OP_EEN_AANVRAAG.map(([m, p, b]): [string, string, unknown?] => [m, `/aanvragen/JA-1${p}`, b]),
];

describe('de route van de medewerkers van Jeugd', () => {
  it('toewijzen, zien, oppakken en herverdelen, zonder iets te bewaren in een cache', async () => {
    expect(await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE)).toMatchObject({
      status: 200,
      body: { id: 'JA-1', consulent: 'u-jasmijn' },
    });
    const lijst = await vraag('GET', '/werkvoorraad', await jasmijn());
    expect(lijst).toMatchObject({ status: 200, body: [{ id: 'JA-1', stand: 'toegewezen' }] });
    expect(lijst.kop.get('cache-control')).toBe('no-store');
    expect(await vraag('GET', '/aanvragen/JA-1', await jasmijn())).toMatchObject({ status: 200, body: { id: 'JA-1' } });
    expect(await vraag('POST', '/aanvragen/JA-1/oppakken', await jasmijn())).toMatchObject({
      status: 200,
      body: { id: 'JA-1', stand: 'in behandeling' },
    });
    expect(await vraag('GET', '/teams', await joost())).toMatchObject({
      status: 200,
      body: [{ id: 'jeugd', aanvragen: [{ id: 'JA-1', consulent: 'u-jasmijn' }] }],
    });
  });

  it('een verouderde lijst 409 en een fout in de inhoud 422, elk met de reden', async () => {
    await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE);
    expect(await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE)).toMatchObject({
      status: 409,
      body: { reden: 'toewijzing veranderd' },
    });
    const zonderReden = { van: 'u-jasmijn', naar: 'u-jelle' };
    expect(await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), zonderReden)).toMatchObject({
      status: 422,
      body: { reden: 'reden ontbreekt' },
    });
  });

  it('de andere ouder en de blokkade: pas na het oppakken, met de reden als het niet past', async () => {
    const wie = await jasmijn();
    const doe = (pad: string, body?: unknown) => vraag('POST', `/aanvragen/JA-1${pad}`, wie, body);
    const uitkomst = { uitkomst: 'niet bereikt', dag: '2027-02-10', manier: 'brief' };
    await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE);
    expect(await doe('/andere-ouder', uitkomst)).toMatchObject({ status: 409, body: { reden: 'nog niet opgepakt' } });

    await doe('/oppakken');
    expect(await doe('/andere-ouder', uitkomst)).toMatchObject({ status: 200, body: { uitkomst: 'niet bereikt' } });
    expect(await doe('/andere-ouder', {})).toMatchObject({ status: 422, body: { reden: 'uitkomst ontbreekt' } });
    expect((await doe('/andere-ouder', { ...uitkomst, naam: 'x' })).status).toBe(400);
    expect(await doe('/blokkade/opheffen')).toMatchObject({ status: 409, body: { reden: 'geen blokkade' } });
    const blokkade = { reden: 'onduidelijk wie het gezag heeft' };
    expect(await doe('/blokkade', blokkade)).toMatchObject({ status: 200, body: { geblokkeerd: true } });
    expect(await vraag('GET', '/aanvragen/JA-1', wie)).toMatchObject({
      body: { blokkade, andereOuder: { uitkomsten: [uitkomst] } },
    });
    expect(await doe('/blokkade/opheffen')).toMatchObject({ status: 200, body: { geblokkeerd: false } });
  });

  it.each([{ van: null }, { van: null, naar: ' ' }])('zonder consulent: 422 met de reden (%j)', async (body) => {
    expect(await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), body)).toMatchObject({
      status: 422,
      body: { reden: 'consulent ontbreekt' },
    });
  });

  it.each([
    [{ naar: 'u-jelle' }],
    [{ van: null, naar: 'x'.repeat(65) }],
    [{ van: null, naar: 'u-jelle', team: 'ander' }],
    [{ van: null, naar: 'u-jelle', toelichting: 'x'.repeat(2001) }],
  ])('een vormfout: 400 zonder auditregel (%j)', async (body) => {
    expect((await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), body)).status).toBe(400);
    expect(opslag.audit).toEqual([]);
  });

  it('een bezette aanvraag: 503 met Retry-After', async () => {
    opslag.bezet = true;
    const antwoord = await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE);
    expect(antwoord.status).toBe(503);
    expect(antwoord.kop.get('retry-after')).toBe('2');
  });
});

describe('elke route met elke rol (V-J21, V-J23)', () => {
  it.each(ROUTES)('%s %s zonder token: 401', async (methode, pad, body) => {
    expect((await vraag(methode, pad, undefined, body)).status).toBe(401);
  });

  it.each(ROUTES)('%s %s voor een inwoner: 403, zonder auditregel', async (methode, pad, body) => {
    expect((await vraag(methode, pad, await token('u-kees', ['inwoner']), body)).status).toBe(403);
    expect(opslag.audit).toEqual([]);
  });

  const WMO = [['consulent'], ['teamleider'], ['toetser'], ['besluitvormer'], ['beheerder']];

  it.each(WMO)('met alleen de rol %s: de lijsten 403', async (rol) => {
    for (const pad of ['/werkvoorraad', '/teams']) {
      expect((await vraag('GET', pad, await token('u-jasmijn', [rol]))).status).toBe(403);
    }
    expect(opslag.audit).toEqual([]);
  });

  it.each([
    ...WMO.map(([rol]) => [rol, 'vlietdorp']),
    ['jeugdbesluitvormer', 'vlietdorp'],
    ['jeugdconsulent', 'heuvelstad'],
    ['jeugdteamleider', 'heuvelstad'],
  ])('%s in %s: op een nummer precies het antwoord van een nummer dat niet bestaat', async (rol, realm) => {
    await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE);
    const wie = await token('u-jasmijn', [rol ?? ''], realm);
    for (const [methode, pad, body] of OP_EEN_AANVRAAG) {
      const vanaf = opslag.audit.length;
      const bestaat = await vraag(methode, `/aanvragen/JA-1${pad}`, wie, body);
      const bestaatNiet = await vraag(methode, `/aanvragen/JA-9${pad}`, wie, body);
      expect(bestaat.status).toBe(404);
      expect(bestaat.body).toEqual(bestaatNiet.body);
      expect(opslag.audit.slice(vanaf).map((a) => [a.gemeente, a.regel.objectId])).toEqual([
        [realm, 'JA-1'],
        [realm, 'JA-9'],
      ]);
    }
    expect(opslag.toewijzingen).toHaveLength(1);
    expect([opslag.uitkomsten, opslag.blokkades]).toEqual([[], []]);
  });

  it('een nummer met andere tekens: 400', async () => {
    expect((await vraag('GET', '/aanvragen/JA%201', await jasmijn())).status).toBe(400);
  });
});
