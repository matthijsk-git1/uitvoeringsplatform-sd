import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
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
import { TESTBSN_A } from '../../../testhulp/bsn.testhulp.js';
import { GeheugenBeheeropslag } from '../../application/geheugen-beheeropslag.testhulp.js';
import type { Beheertransacties } from '../../application/poorten.js';
import { AanbodBeheren } from '../../application/aanbod-beheren.js';
import { InrichtingBekijken } from '../../application/inrichting-bekijken.js';
import { OndertekeningBeheren } from '../../application/ondertekening-beheren.js';
import { TeamsBeheren } from '../../application/teams-beheren.js';
import { BeleidBeheren } from '../../application/beleid-beheren.js';
import { ControlesBeheren } from '../../application/controles-beheren.js';
import { VoorstellenGoedkeuren } from '../../application/voorstellen-goedkeuren.js';
import { BeleidController } from './beleid.controller.js';
import { GoedkeurenController } from './goedkeuren.controller.js';
import { SignaalgrenzenBeheren } from '../../application/signaalgrenzen-beheren.js';
import { GebruikBeheren } from '../../application/gebruik-beheren.js';
import { WijkenBeheren } from '../../application/wijken-beheren.js';
import { VerdeelregelBeheren } from '../../application/verdeelregel-beheren.js';
import { BeheerController } from './beheer.controller.js';

// De routes van het beheer over HTTP (R-023, ADR-0035), met de echte guards en tokencontrole en een opslag in het
// geheugen. De negatieve gevallen (BE-S1, BE-R2, security.md): zonder of met een verlopen token 401; een consulent,
// teamleider of inwoner 403 zonder auditregel; een beheerder met nog een andere rol 401 (BH2); een vormfout 400 zonder
// auditregel; de andere gemeente ziet niets. Tegen de echte database: beheer.integratie.test.ts. Synthetisch.
const namen = ['vlietdorp', 'heuvelstad'];
const gemeenten = namen.map((g) => parseGemeente(g, namen));
const [vlietdorp, heuvelstad] = gemeenten as [(typeof gemeenten)[number], (typeof gemeenten)[number]];
const FATIMA = '0f8fad5b-d9cb-469f-a165-70867728950e';
const DAAN = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

let opslag: GeheugenBeheeropslag;
const transacties: Beheertransacties = {
  binnen: (gemeente, actor, werk) => opslag.binnen(gemeente, actor, werk),
};

@Module({
  controllers: [BeheerController, BeleidController, GoedkeurenController],
  providers: [
    { provide: TeamsBeheren, useValue: new TeamsBeheren(transacties, () => 'nieuw-team') },
    { provide: InrichtingBekijken, useValue: new InrichtingBekijken(transacties, () => '2027-02-15T10:00:00.000Z') },
    {
      provide: WijkenBeheren,
      useValue: new WijkenBeheren(transacties, () => '2027-02-15T10:00:00.000Z'),
    },
    { provide: GebruikBeheren, useValue: new GebruikBeheren(transacties) },
    {
      provide: OndertekeningBeheren,
      useValue: new OndertekeningBeheren(transacties, () => '2027-02-15T10:00:00.000Z'),
    },
    { provide: VerdeelregelBeheren, useValue: new VerdeelregelBeheren(transacties, () => '2027-02-15T10:00:00.000Z') },
    {
      provide: SignaalgrenzenBeheren,
      useValue: new SignaalgrenzenBeheren(transacties, () => '2027-02-15T10:00:00.000Z'),
    },
    {
      provide: VoorstellenGoedkeuren,
      useValue: new VoorstellenGoedkeuren(transacties, () => '2027-02-15T10:00:00.000Z'),
    },
    { provide: BeleidBeheren, useValue: new BeleidBeheren(transacties, () => '2027-02-15T10:00:00.000Z') },
    { provide: ControlesBeheren, useValue: new ControlesBeheren(transacties, () => '2027-02-15T10:00:00.000Z') },
    {
      provide: AanbodBeheren,
      useValue: new AanbodBeheren(
        transacties,
        () => '2027-02-15T10:00:00.000Z',
        () => 'nieuw',
      ),
    },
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
  const module = await Test.createTestingModule({ imports: [AuthenticatieModule, TestModule] })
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
  opslag = new GeheugenBeheeropslag();
  const s = opslag.stand(vlietdorp);
  s.teams.push({ id: 'noord', naam: 'Team Noord', domein: 'wmo' });
  s.medewerkers.push({ id: FATIMA, naam: 'Fatima Synthetisch' });
  s.leden.push({ team: 'noord', medewerker: FATIMA, rol: 'consulent' });
  opslag.stand(heuvelstad).teams.push({ id: 'west', naam: 'Team West', domein: 'wmo' });
});

const tokenVan = (
  rollen: string[],
  realm = 'vlietdorp',
  extra: { verlooptOver?: string; sub?: string; naam?: string } = {},
) =>
  maakToken(sleutels, {
    realm,
    rollen,
    sub: 'u-bram',
    bsn: rollen.includes('inwoner') ? TESTBSN_A : undefined,
    ...extra,
  });

const vraag = async (methode: string, pad: string, token?: string, body?: unknown) =>
  fetch(`${basis}${pad}`, {
    method: methode,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const NIEUWE_AANBIEDER = { soort: 'aanbieder toevoegen', naam: 'Aanbieder Noord (synthetisch)', agbCode: '00000077' };
const VERDEELREGEL = '/beheer/inrichting/verdeelregel/noord';
const SIGNAALGRENS = '/beheer/inrichting/signaalgrenzen/wmo-onderzoek';
const WIJK = '/beheer/inrichting/wijken/051801';
const BIJ_NOORD = { team: 'noord', ingangsdag: '2027-03-01' };
const TOETS = '/beheer/inrichting/controles/toets';
const BELEID = '/beheer/inrichting/beleid';
const NIEUW_BELEID = {
  vrijgesteldPercentage: 12_000,
  draagkrachtpercentage: 4000,
  draagkrachtperiode: 12,
  drempelbedragToepassen: false,
  eigenDrempelbedrag: null,
  aanvraagtermijn: 3,
  bron: 'Collegebesluit (synthetisch)',
  ingangsdag: '2027-03-01',
  laatsteDag: '2027-12-31',
};
const BELEIDSVOORSTEL = { beleid: NIEUW_BELEID, versie: 0, waarom: 'Synthetisch: nieuw beleid.' };
const VANAF_MAART = { ingangsdag: '2027-03-01' };
const UITZETTEN = { soort: 'uitzetten', ...VANAF_MAART };
const VOORSTEL = { ...UITZETTEN, versie: 0, waarom: 'Synthetisch: de proef is afgelopen.' };
const DRIE_WEKEN = { dagen: 21, ingangsdag: '2027-03-01' };
const OP_AANTAL = { soort: 'caseload', ingangsdag: '2027-03-01' };

const ROUTES: [string, string, unknown?][] = [
  ['GET', '/beheer/teams'],
  ['GET', '/beheer/teams/noord'],
  ['GET', '/beheer/medewerkers'],
  ['GET', '/beheer/inrichting'],
  ['GET', '/beheer/inrichting/ondertekening/wmo'],
  [
    'POST',
    '/beheer/inrichting/ondertekening/wmo',
    { functie: 'teammanager Wmo', mandaatbesluit: 'Mandaatbesluit 2027', ingangsdag: '2027-03-01' },
  ],
  ['POST', '/beheer/inrichting/ondertekening/wmo/intrekken', { ingangsdag: '2027-03-01' }],
  ['GET', '/beheer/inrichting/verdeelregel/noord'],
  ['POST', '/beheer/inrichting/verdeelregel/noord', { ...OP_AANTAL, versie: 0 }],
  ['POST', '/beheer/inrichting/verdeelregel/noord/gevolgen', OP_AANTAL],
  ['POST', '/beheer/inrichting/verdeelregel/noord/intrekken', { ingangsdag: '2027-03-01', versie: 1 }],
  ['GET', '/beheer/inrichting/signaalgrenzen'],
  ['POST', SIGNAALGRENS, { ...DRIE_WEKEN, versie: 0 }],
  ['POST', `${SIGNAALGRENS}/gevolgen`, DRIE_WEKEN],
  ['POST', `${SIGNAALGRENS}/intrekken`, { ingangsdag: '2027-03-01', versie: 1 }],
  ['GET', '/beheer/inrichting/wijken'],
  ['POST', WIJK, { ...BIJ_NOORD, versie: 0 }],
  ['POST', `${WIJK}/intrekken`, { ingangsdag: '2027-03-01', versie: 1 }],
  ['GET', '/beheer/inrichting/gebruik'],
  ['POST', '/beheer/inrichting/gebruik', { tellen: true }],
  ['GET', '/beheer/inrichting/controles'],
  ['POST', `${TOETS}/aanzetten`, { ...VANAF_MAART, versie: 0 }],
  ['POST', `${TOETS}/gevolgen`, VANAF_MAART],
  ['POST', `${TOETS}/intrekken`, { ...VANAF_MAART, versie: 1 }],
  ['POST', `${TOETS}/voorstellen`, VOORSTEL],
  ['POST', `${TOETS}/voorstellen/gevolgen`, UITZETTEN],
  ['POST', '/beheer/voorstellen/1/intrekken', {}],
  ['GET', BELEID],
  ['POST', `${BELEID}/voorstellen`, BELEIDSVOORSTEL],
  ['POST', `${BELEID}/voorstellen/gevolgen`, NIEUW_BELEID],
  ['POST', `${BELEID}/voorstellen/1/intrekken`, {}],
  ['GET', '/beheer/inrichting/aanbod'],
  ['POST', '/beheer/inrichting/aanbod', NIEUWE_AANBIEDER],
  ['POST', '/beheer/inrichting/aanbod/gevolgen', NIEUWE_AANBIEDER],
  ['POST', '/beheer/teams', { naam: 'Team Oost' }],
  ['PUT', '/beheer/teams/noord/naam', { naam: 'Team N' }],
  ['POST', '/beheer/teams/noord/nieuwe-zaken', {}],
  ['POST', '/beheer/teams/noord/leden', { medewerker: FATIMA, rol: 'teamleider' }],
  ['POST', '/beheer/teams/noord/leden/beeindigen', { medewerker: FATIMA, rol: 'consulent' }],
  ['POST', '/beheer/medewerkers', { id: DAAN, naam: 'Daan Synthetisch' }],
  ['PUT', `/beheer/medewerkers/${FATIMA}/naam`, { naam: 'Fatma Synthetisch' }],
];

/** De routes van de goedkeurder (R-079). */
const GOEDKEURROUTES: [string, string, unknown?][] = [
  ['GET', '/beheer/voorstellen'],
  ['POST', '/beheer/voorstellen/1/goedkeuren', {}],
  ['POST', '/beheer/voorstellen/1/afwijzen', { reden: 'Synthetisch' }],
];

describe('wie mag (BE-S1, BE-S3)', () => {
  it.each([...ROUTES, ...GOEDKEURROUTES])('%s %s zonder token: 401, niets gelezen', async (methode, pad, body) => {
    expect((await vraag(methode, pad, undefined, body)).status).toBe(401);
    expect(opslag.actoren).toEqual([]);
  });

  it.each(ROUTES)('%s %s met een verlopen token: 401', async (methode, pad, body) => {
    expect(
      (await vraag(methode, pad, await tokenVan(['beheerder'], 'vlietdorp', { verlooptOver: '-1m' }), body)).status,
    ).toBe(401);
  });

  it.each([
    ['een consulent', ['consulent']],
    ['een teamleider', ['teamleider']],
    ['een inwoner', ['inwoner']],
    ['een goedkeurder, behalve bij het goedkeuren', ['goedkeurder']],
  ])('%s: 403 op elke route, geen auditregel, niets gelezen', async (_omschrijving, rollen) => {
    const token = await tokenVan(rollen);
    for (const [methode, pad, body] of rollen.includes('goedkeurder') ? ROUTES : [...ROUTES, ...GOEDKEURROUTES]) {
      expect((await vraag(methode, pad, token, body)).status, `${methode} ${pad}`).toBe(403);
    }
    expect(opslag.actoren).toEqual([]);
    expect(opslag.audit).toEqual([]);
  });

  it('een beheerder zonder de rol goedkeurder: 403 bij het goedkeuren, niets gelezen (R-079)', async () => {
    const token = await tokenVan(['beheerder']);
    for (const [methode, pad, body] of GOEDKEURROUTES) {
      expect((await vraag(methode, pad, token, body)).status, `${methode} ${pad}`).toBe(403);
    }
    expect([opslag.actoren, opslag.audit]).toEqual([[], []]);
  });

  it.each([['consulent'], ['teamleider']])('een beheerder die ook %s is: 401 (BH2)', async (rol) => {
    expect((await vraag('GET', '/beheer/teams', await tokenVan(['beheerder', rol]))).status).toBe(401);
    expect(opslag.actoren).toEqual([]);
  });
});

describe('elke gemeente apart (ADR-0003)', () => {
  it.each([...ROUTES, ...GOEDKEURROUTES])('%s %s: alleen in de gemeente van het token', async (methode, pad, body) => {
    for (const [eigen, andere] of [
      [vlietdorp, heuvelstad],
      [heuvelstad, vlietdorp],
    ] as const) {
      const vooraf = structuredClone(opslag.stand(andere));
      const vanaf = opslag.audit.length;
      const antwoord = await vraag(methode, pad, await tokenVan(['beheerder', 'goedkeurder'], eigen), body);

      // Wat er in de eigen gemeente uitkomt, staat hieronder per route; hier telt dat de use case is bereikt.
      expect([200, 201, 404, 409, 422]).toContain(antwoord.status);
      expect(opslag.stand(andere)).toEqual(vooraf);
      expect(opslag.audit.slice(vanaf).filter((a) => a.gemeente !== eigen)).toEqual([]);
    }
  });
});

describe('de beheerder', () => {
  it('de naam uit het token staat bij de laatste wijzigingen, ook voor een andere beheerder; bij de buren niet (GC-291)', async () => {
    const bram = await tokenVan(['beheerder'], 'vlietdorp', { naam: 'Bram Synthetisch' });
    expect((await vraag('PUT', '/beheer/teams/noord/naam', bram, { naam: 'Team N' })).status).toBe(200);

    const lies = await tokenVan(['beheerder'], 'vlietdorp', { sub: 'u-lies' });
    const gezien = await vraag('GET', '/beheer/teams/noord', lies);

    expect(await gezien.json()).toMatchObject({ wijzigingen: [{ door: { id: 'u-bram', naam: 'Bram Synthetisch' } }] });
    expect(opslag.stand(heuvelstad).beheerdernamen).toEqual({});
  });

  it('GET /beheer/teams/:team: het team en de laatste wijzigingen; onbekend 404, een ID van de verkeerde vorm 400', async () => {
    const token = await tokenVan(['beheerder']);
    await vraag('PUT', '/beheer/teams/noord/naam', token, { naam: 'Team N' });
    const antwoord = await vraag('GET', '/beheer/teams/noord', token);

    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    const { team, wijzigingen, meer } = (await antwoord.json()) as {
      team: { id: string; naam: string };
      wijzigingen: unknown;
      meer: boolean;
    };
    expect([team.id, team.naam, meer]).toEqual(['noord', 'Team N', false]);
    expect(wijzigingen).toEqual([
      {
        tijdstip: '2026-11-16T09:00:00.000Z',
        soort: 'naam gewijzigd',
        door: { id: 'u-bram', naam: null },
        naam: 'Team N',
        naamOud: 'Team Noord',
        lid: null,
        rol: null,
      },
    ]);
    expect((await vraag('GET', '/beheer/teams/west', token)).status).toBe(404);
    const audit = opslag.audit.length;
    expect((await vraag('GET', '/beheer/teams/a%20b', token)).status).toBe(400);
    expect(opslag.audit).toHaveLength(audit);
  });

  it('GET /beheer/teams: de teams van de eigen gemeente, no-store, een auditregel per team', async () => {
    const antwoord = await vraag('GET', '/beheer/teams', await tokenVan(['beheerder']));

    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    expect(await antwoord.json()).toEqual({
      teams: [
        {
          id: 'noord',
          naam: 'Team Noord',
          domein: 'wmo',
          ontvangtNieuweZaken: false,
          leden: [{ medewerker: FATIMA, naam: 'Fatima Synthetisch', rol: 'consulent', ingelogd: false }],
        },
      ],
    });
    expect(opslag.audit.map((a) => [a.gemeente, a.regel.handeling, a.regel.objectId])).toEqual([
      ['vlietdorp', 'raadplegen', 'noord'],
    ]);
  });

  it('GET /beheer/inrichting: de eigen gemeente, no-store, met een auditregel op de inrichting (R-050, AUD-014)', async () => {
    const tijdstip = new Date('2026-11-02T10:00:00Z');
    opslag
      .stand(vlietdorp)
      .inrichting.aanbieders.push({ naam: 'Aanbieder Vlietdorp', agbCode: '00000001', laatsteDag: null });
    opslag.stand(vlietdorp).inrichting.wijzigingen.push({ tabel: 'aanbieder', veld: null, tijdstip });
    const antwoord = await vraag('GET', '/beheer/inrichting', await tokenVan(['beheerder']));
    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    expect(await antwoord.json()).toMatchObject({
      instelling: null,
      aanbieders: [{ naam: 'Aanbieder Vlietdorp', agbCode: '00000001', laatsteDag: null }],
      laatstGewijzigd: { aanbieders: '2026-11-02T10:00:00.000Z', toets: null },
    });
    expect(opslag.audit.map((a) => [a.gemeente, a.regel.objecttype, a.regel.objectId, a.regel.doel])).toEqual([
      ['vlietdorp', 'inrichting', 'vlietdorp', 'inrichting beheren'],
    ]);
    const buren = await vraag('GET', '/beheer/inrichting', await tokenVan(['beheerder'], 'heuvelstad'));
    expect(await buren.json()).toMatchObject({ aanbieders: [] });
  });

  it('de verdeelregel: de gevolgen, vastleggen, bekijken en intrekken, alleen in de eigen gemeente (R-076)', async () => {
    const token = await tokenVan(['beheerder']);
    const s = opslag.stand(vlietdorp);
    s.bezetting['noord|2027-03-01'] = { doenMee: 1, afwezig: 0, nooitIngelogd: 1 };
    s.onverdeeld['noord'] = { teVerdelen: 2, voorTeamleider: 1 };

    const gevolgen = await vraag('POST', `${VERDEELREGEL}/gevolgen`, token, OP_AANTAL);
    expect([gevolgen.status, await gevolgen.json()]).toEqual([
      200,
      {
        consulenten: { doenMee: 1, afwezig: 0, nooitIngelogd: 1 },
        meldingen: { krijgenConsulent: 2, blijvenLiggen: 1 },
      },
    ]);
    const gekozen = await vraag('POST', VERDEELREGEL, token, { ...OP_AANTAL, versie: 0 });
    const team = { id: 'noord', naam: 'Team Noord' };
    expect([gekozen.status, await gekozen.json()]).toEqual([
      200,
      { team, nu: 'geen', gepland: [OP_AANTAL], versie: 1 },
    ]);
    expect(await (await vraag('GET', VERDEELREGEL, token)).json()).toMatchObject({ versie: 1, meer: false });

    const buren = await vraag('GET', VERDEELREGEL, await tokenVan(['beheerder'], 'heuvelstad'));
    expect(buren.status).toBe(404);

    const weg = await vraag('POST', `${VERDEELREGEL}/intrekken`, token, { ingangsdag: '2027-03-01', versie: 1 });
    expect([weg.status, await weg.json()]).toMatchObject([200, { gepland: [], versie: 2 }]);
  });

  it('wie intussen een ander voor liet gaan, krijgt 409 met de reden; een andere weigering is 422 (R-076)', async () => {
    const token = await tokenVan(['beheerder']);
    await vraag('POST', VERDEELREGEL, token, { ...OP_AANTAL, versie: 0 });
    const oud = await vraag('POST', VERDEELREGEL, token, { soort: 'geen', ingangsdag: '2027-02-15', versie: 0 });
    expect([oud.status, await oud.json()]).toMatchObject([409, { reden: 'intussen gewijzigd' }]);
    const zelfde = await vraag('POST', VERDEELREGEL, token, { ...OP_AANTAL, versie: 1 });
    expect([zelfde.status, await zelfde.json()]).toMatchObject([422, { reden: 'niets veranderd' }]);
  });

  it('de signaalgrenzen: de gevolgen, vastleggen, bekijken en intrekken, alleen in de eigen gemeente (R-077)', async () => {
    const token = await tokenVan(['beheerder']);
    opslag.stand(vlietdorp).lopend['wmo-onderzoek'] = [
      { begindag: kalenderdatum('2027-01-21'), aanvulling: null, dagenUitstel: 0, aantal: 2 },
    ];
    const gevolgen = await vraag('POST', `${SIGNAALGRENS}/gevolgen`, token, DRIE_WEKEN);
    expect([gevolgen.status, await gevolgen.json()]).toEqual([200, { lopend: 2, letOpNu: 0, letOpStraks: 2 }]);
    const gekozen = await vraag('POST', SIGNAALGRENS, token, { ...DRIE_WEKEN, versie: 0 });
    expect([gekozen.status, await gekozen.json()]).toEqual([
      200,
      { termijn: 'wmo-onderzoek', nu: 14, gepland: [DRIE_WEKEN], versie: 1 },
    ]);
    const versies = async (gemeente: string) => {
      const antwoord = await vraag('GET', '/beheer/inrichting/signaalgrenzen', await tokenVan(['beheerder'], gemeente));
      const { signaalgrenzen } = (await antwoord.json()) as { signaalgrenzen: { versie: number }[] };
      return signaalgrenzen.map((g) => g.versie);
    };
    expect([await versies('vlietdorp'), await versies('heuvelstad')]).toEqual([
      [1, 0],
      [0, 0],
    ]);

    const oud = await vraag('POST', SIGNAALGRENS, token, { dagen: 10, ingangsdag: '2027-02-15', versie: 0 });
    expect([oud.status, await oud.json()]).toMatchObject([409, { reden: 'intussen gewijzigd' }]);
    const teVeel = await vraag('POST', SIGNAALGRENS, token, { ...DRIE_WEKEN, dagen: 29, versie: 1 });
    expect([teVeel.status, await teVeel.json()]).toMatchObject([422, { reden: 'dagen buiten de grenzen' }]);
    const jeugd = '/beheer/inrichting/signaalgrenzen/jeugd-beslissen';
    expect((await vraag('POST', jeugd, token, { ...DRIE_WEKEN, versie: 0 })).status).toBe(404);

    const weg = await vraag('POST', `${SIGNAALGRENS}/intrekken`, token, { ingangsdag: '2027-03-01', versie: 1 });
    expect([weg.status, await weg.json()]).toMatchObject([200, { gepland: [], versie: 2 }]);
  });

  it('de wijken: koppelen, bekijken en intrekken, alleen in de eigen gemeente (R-082)', async () => {
    const token = await tokenVan(['beheerder']);
    const s = opslag.stand(vlietdorp);
    s.wijktabel.wijken.push({ code: '051801', naam: 'Kreek', vervallen: false });
    s.leden.push({ team: 'noord', medewerker: FATIMA, rol: 'teamleider' });
    const gekoppeld = await vraag('POST', WIJK, token, { ...BIJ_NOORD, versie: 0 });
    expect(gekoppeld.status).toBe(200);
    const gepland = (await gekoppeld.json()) as { gepland: { team: { id: string } }[]; versie: number };
    expect([gepland.gepland.map((g) => g.team.id), gepland.versie]).toEqual([['noord'], 1]);
    const wijken = async (gemeente: string) => {
      const antwoord = await vraag('GET', '/beheer/inrichting/wijken', await tokenVan(['beheerder'], gemeente));
      return ((await antwoord.json()) as { wijken: { wijkcode: string }[] }).wijken.map((w) => w.wijkcode);
    };
    expect([await wijken('vlietdorp'), await wijken('heuvelstad')]).toEqual([['051801'], []]);

    const oud = await vraag('POST', WIJK, token, { team: null, ingangsdag: '2027-03-01', versie: 0 });
    expect([oud.status, await oud.json()]).toMatchObject([409, { reden: 'intussen gewijzigd' }]);
    const gisteren = await vraag('POST', WIJK, token, { team: null, ingangsdag: '2027-02-14', versie: 1 });
    expect([gisteren.status, await gisteren.json()]).toMatchObject([422, { reden: 'dag in het verleden' }]);
    const nooit = '/beheer/inrichting/wijken/051877';
    expect((await vraag('POST', nooit, token, { ...BIJ_NOORD, versie: 0 })).status).toBe(404);

    const weg = await vraag('POST', `${WIJK}/intrekken`, token, { ingangsdag: '2027-03-01', versie: 1 });
    expect([weg.status, await weg.json()]).toMatchObject([200, { gepland: [], versie: 2 }]);
  });

  it('het gebruik van schermen: aanzetten en bekijken, alleen in de eigen gemeente (R-087)', async () => {
    const GEBRUIK = '/beheer/inrichting/gebruik';
    const token = await tokenVan(['beheerder']);
    const aan = await vraag('POST', GEBRUIK, token, { tellen: true });
    expect([aan.status, await aan.json()]).toMatchObject([200, { tellen: true, minstens: 5, maanden: [] }]);
    const nogEens = await vraag('POST', GEBRUIK, token, { tellen: true });
    expect([nogEens.status, await nogEens.json()]).toMatchObject([409, { reden: 'intussen gewijzigd' }]);
    expect((await vraag('POST', GEBRUIK, token, { tellen: 'ja' })).status).toBe(400);
    const stand = async (gemeente: string) =>
      ((await (await vraag('GET', GEBRUIK, await tokenVan(['beheerder'], gemeente))).json()) as { tellen: boolean })
        .tellen;
    expect([await stand('vlietdorp'), await stand('heuvelstad')]).toEqual([true, false]);
  });

  it('de controles: de gevolgen, aanzetten en bekijken, alleen in de eigen gemeente; uitzetten zonder voorstel heeft geen route (R-078)', async () => {
    const token = await tokenVan(['beheerder']);
    const geldtVan = kalenderdatum('2027-01-04');
    for (const gemeente of [vlietdorp, heuvelstad]) {
      opslag.stand(gemeente).controles.push({ volgnummer: 1, controle: 'toets', geldtVan, aan: false });
    }
    opslag.stand(vlietdorp).aangebodenPerToets.push({ metToets: false, aantal: 3 });
    const gevolgen = await vraag('POST', `${TOETS}/gevolgen`, token, VANAF_MAART);
    expect([gevolgen.status, await gevolgen.json()]).toEqual([200, { vervalt: 3 }]);
    const aangezet = await vraag('POST', `${TOETS}/aanzetten`, token, { ...VANAF_MAART, versie: 1 });
    expect([aangezet.status, await aangezet.json()]).toEqual([
      200,
      {
        controle: 'toets',
        aan: false,
        gepland: [{ ...VANAF_MAART, aan: true, intrekken: 'voorstel' }],
        versie: 2,
        voorstel: null,
      },
    ]);
    const versies = async (gemeente: string) => {
      const antwoord = await vraag('GET', '/beheer/inrichting/controles', await tokenVan(['beheerder'], gemeente));
      const { controles } = (await antwoord.json()) as { controles: { versie: number }[] };
      return controles.map((c) => c.versie);
    };
    expect([await versies('vlietdorp'), await versies('heuvelstad')]).toEqual([
      [2, 0, 0],
      [1, 0, 0],
    ]);

    const oud = await vraag('POST', `${TOETS}/aanzetten`, token, { ingangsdag: '2027-02-15', versie: 1 });
    expect([oud.status, await oud.json()]).toMatchObject([409, { reden: 'intussen gewijzigd' }]);
    const alZo = await vraag('POST', `${TOETS}/aanzetten`, token, { ...VANAF_MAART, versie: 2 });
    expect([alZo.status, await alZo.json()]).toMatchObject([422, { reden: 'niets veranderd' }]);
    for (const pad of [TOETS, `${TOETS}/uitzetten`]) {
      expect((await vraag('POST', pad, token, { ...VANAF_MAART, versie: 2 })).status).toBe(404);
    }
    const weg = await vraag('POST', `${TOETS}/intrekken`, token, { ...VANAF_MAART, versie: 2 });
    expect([weg.status, await weg.json()]).toMatchObject([422, { reden: 'goedkeuring nodig' }]);
  });

  it('een voorstel: de gevolgen, voorstellen, en goedkeuren door een ander in dezelfde gemeente (R-079)', async () => {
    const bram = await tokenVan(['beheerder']);
    const gijs = await tokenVan(['goedkeurder'], 'vlietdorp', { sub: 'u-gijs' });
    opslag.stand(vlietdorp).aangebodenPerToets.push({ metToets: true, aantal: 2 });
    const gevolgen = await vraag('POST', `${TOETS}/voorstellen/gevolgen`, bram, UITZETTEN);
    expect([gevolgen.status, await gevolgen.json()]).toEqual([200, { vervalt: 2, eenPersoon: false, weerAan: null }]);
    const voorgesteld = await vraag('POST', `${TOETS}/voorstellen`, bram, VOORSTEL);
    expect([voorgesteld.status, await voorgesteld.json()]).toMatchObject([
      201,
      { controle: 'toets', aan: true, gepland: [], versie: 0, voorstel: { nummer: 1, status: 'open' } },
    ]);
    const nogEen = await vraag('POST', `${TOETS}/voorstellen`, bram, VOORSTEL);
    expect([nogEen.status, await nogEen.json()]).toMatchObject([422, { reden: 'al een voorstel' }]);

    const buur = await tokenVan(['goedkeurder'], 'heuvelstad', { sub: 'u-greet' });
    expect((await vraag('POST', '/beheer/voorstellen/1/goedkeuren', buur, {})).status).toBe(404);
    const beide = await tokenVan(['beheerder', 'goedkeurder']);
    const eigen = await vraag('POST', '/beheer/voorstellen/1/goedkeuren', beide, {});
    expect([eigen.status, await eigen.json()]).toMatchObject([422, { reden: 'eigen voorstel' }]);

    const lijst = await vraag('GET', '/beheer/voorstellen', gijs);
    expect(lijst.headers.get('cache-control')).toBe('no-store');
    expect(await lijst.json()).toMatchObject({ open: [{ nummer: 1, waarom: VOORSTEL.waarom }], eerder: [] });
    const goed = await vraag('POST', '/beheer/voorstellen/1/goedkeuren', gijs, {});
    expect([goed.status, await goed.json()]).toMatchObject([200, { nummer: 1, status: 'goedgekeurd' }]);
    const teLaat = await vraag('POST', '/beheer/voorstellen/1/afwijzen', gijs, { reden: 'Synthetisch' });
    expect([teLaat.status, await teLaat.json()]).toMatchObject([422, { reden: 'al afgehandeld' }]);
    const weg = await vraag('POST', `${TOETS}/intrekken`, bram, { ...VANAF_MAART, versie: 1 });
    expect([weg.status, await weg.json()]).toMatchObject([200, { gepland: [], versie: 2 }]);
  });

  it('nieuw beleid: de gevolgen, voorstellen, intrekken, en goedkeuren door een ander (R-080)', async () => {
    const bram = await tokenVan(['beheerder']);
    const gijs = await tokenVan(['goedkeurder'], 'vlietdorp', { sub: 'u-gijs' });
    const s = opslag.stand(vlietdorp);
    s.ontvangend = { ...s.ontvangend, inkomen: 'inkomen' };
    const gevolgen = await vraag('POST', `${BELEID}/voorstellen/gevolgen`, bram, NIEUW_BELEID);
    expect([gevolgen.status, await gevolgen.json()]).toEqual([
      200,
      { nu: null, daarna: { vanaf: '2028-01-01', beleid: null } },
    ]);
    const voorgesteld = await vraag('POST', `${BELEID}/voorstellen`, bram, BELEIDSVOORSTEL);
    expect([voorgesteld.status, await voorgesteld.json()]).toMatchObject([
      201,
      { perioden: [], versie: 0, voorstel: { nummer: 1, soort: 'beleid', beleid: NIEUW_BELEID, status: 'open' } },
    ]);
    const weg = await vraag('POST', `${BELEID}/voorstellen/1/intrekken`, bram, {});
    expect([weg.status, await weg.json()]).toMatchObject([200, { voorstel: { status: 'ingetrokken' } }]);
    await vraag('POST', `${BELEID}/voorstellen`, bram, BELEIDSVOORSTEL);
    const goed = await vraag('POST', '/beheer/voorstellen/2/goedkeuren', gijs, {});
    expect([goed.status, await goed.json()]).toMatchObject([
      200,
      { nummer: 2, soort: 'beleid', status: 'goedgekeurd' },
    ]);
    const nu = await vraag('GET', BELEID, bram);
    expect(nu.headers.get('cache-control')).toBe('no-store');
    expect(await nu.json()).toMatchObject({
      beleid: { perioden: [{ vanaf: '2027-03-01', totEnMet: '2027-12-31', beleid: { draagkrachtpercentage: 4000 } }] },
    });
    const buur = await vraag('GET', BELEID, await tokenVan(['beheerder'], 'heuvelstad'));
    expect(await buur.json()).toEqual({ beleid: null });
  });

  it.each([
    ['een half percent van een percent', { ...NIEUW_BELEID, draagkrachtpercentage: 0.5 }],
    ['een onbekend veld', { ...NIEUW_BELEID, normAlleenstaande: 1 }],
    ['een dag die niet bestaat', { ...NIEUW_BELEID, laatsteDag: '2027-02-30' }],
    ['zonder bron', { ...NIEUW_BELEID, bron: undefined }],
  ])('beleid met %s: 400, zonder auditregel', async (_wat, beleid) => {
    const token = await tokenVan(['beheerder']);
    expect((await vraag('POST', `${BELEID}/voorstellen/gevolgen`, token, beleid)).status).toBe(400);
    expect((await vraag('POST', `${BELEID}/voorstellen`, token, { ...BELEIDSVOORSTEL, beleid })).status).toBe(400);
    expect(opslag.audit).toEqual([]);
  });

  it('een voorstel intrekken, en de reden bij het afwijzen is verplicht (R-079)', async () => {
    const bram = await tokenVan(['beheerder']);
    const gijs = await tokenVan(['goedkeurder'], 'vlietdorp', { sub: 'u-gijs' });
    await vraag('POST', `${TOETS}/voorstellen`, bram, VOORSTEL);
    const zonder = await vraag('POST', '/beheer/voorstellen/1/afwijzen', gijs, { reden: ' ' });
    expect([zonder.status, await zonder.json()]).toMatchObject([422, { reden: 'reden ongeldig' }]);
    const weg = await vraag('POST', '/beheer/voorstellen/1/intrekken', bram, {});
    expect([weg.status, await weg.json()]).toMatchObject([200, { voorstel: { nummer: 1, status: 'ingetrokken' } }]);
    expect((await vraag('POST', '/beheer/voorstellen/2/intrekken', bram, {})).status).toBe(404);
  });

  it('de ondertekening: vastleggen, bekijken en intrekken, alleen in de eigen gemeente (R-074)', async () => {
    const pad = '/beheer/inrichting/ondertekening/wmo';
    const token = await tokenVan(['beheerder']);
    const nieuw = { functie: 'teammanager Wmo', mandaatbesluit: 'Mandaatbesluit 2027' };
    const vastgelegd = await vraag('POST', pad, token, { ...nieuw, ingangsdag: '2027-03-01' });
    expect(vastgelegd.status).toBe(200);
    expect(await vastgelegd.json()).toEqual({
      domein: 'wmo',
      nu: { functie: null, mandaatbesluit: null },
      gepland: [{ ingangsdag: '2027-03-01', ...nieuw }],
    });
    const bekeken = await vraag('GET', pad, token);
    expect(bekeken.headers.get('cache-control')).toBe('no-store');
    expect(await bekeken.json()).toMatchObject({
      aangeboden: 0,
      wijzigingen: [{ soort: 'vastgelegd', ingangsdag: '2027-03-01', door: { id: 'u-bram', naam: null }, ...nieuw }],
      meer: false,
    });
    const buren = await vraag('GET', pad, await tokenVan(['beheerder'], 'heuvelstad'));
    expect(await buren.json()).toMatchObject({ gepland: [], wijzigingen: [] });
    expect((await vraag('POST', `${pad}/intrekken`, token, { ingangsdag: '2027-03-01' })).status).toBe(200);
    const nogEens = await vraag('POST', `${pad}/intrekken`, token, { ingangsdag: '2027-03-01' });
    expect(nogEens.status).toBe(422);
    expect(await nogEens.json()).toMatchObject({ reden: 'geen geplande wijziging' });
  });

  it('het aanbod: vastleggen, vooruitkijken en bekijken, alleen in de eigen gemeente (R-075)', async () => {
    const pad = '/beheer/inrichting/aanbod';
    const token = await tokenVan(['beheerder']);
    const vastgelegd = await vraag('POST', pad, token, NIEUWE_AANBIEDER);
    expect(vastgelegd.status).toBe(200);
    expect(await vastgelegd.json()).toEqual({ id: 'aanbieder-nieuw' });
    const voorziening = {
      soort: 'voorziening toevoegen',
      naam: 'dagbesteding',
      aanbieder: 'aanbieder-nieuw',
      categorie: '07',
      code: 'NG07',
      ingangsdag: '2027-03-01',
    };
    const gevolgen = await vraag('POST', `${pad}/gevolgen`, token, voorziening);
    expect(gevolgen.status).toBe(200);
    expect(await gevolgen.json()).toEqual({ vervallen: 0, zonderBesluit: 0 });
    expect((await vraag('POST', pad, token, voorziening)).status).toBe(200);

    const bekeken = await vraag('GET', pad, token);
    expect(bekeken.headers.get('cache-control')).toBe('no-store');
    expect(await bekeken.json()).toMatchObject({
      aanbieders: [{ id: 'aanbieder-nieuw', agbCode: '00000077', laatsteDag: null }],
      voorzieningen: [{ naam: 'dagbesteding', nu: null, gepland: [{ ingangsdag: '2027-03-01', code: 'NG07' }] }],
      jeugdproducten: null,
      wijzigingen: [{ onderdeel: 'product' }, { onderdeel: 'voorziening' }, { onderdeel: 'aanbieder' }],
      meer: false,
    });
    const buren = await vraag('GET', pad, await tokenVan(['beheerder'], 'heuvelstad'));
    expect(await buren.json()).toMatchObject({ aanbieders: [], voorzieningen: [], wijzigingen: [] });

    const nogEens = await vraag('POST', pad, token, NIEUWE_AANBIEDER);
    expect(nogEens.status).toBe(422);
    expect(await nogEens.json()).toMatchObject({ reden: 'agb-code bestaat al' });
    const van = { domein: 'wmo', voorziening: 'onbekend' };
    const onbekend = await vraag('POST', pad, token, { soort: 'laatste dag product', van, laatsteDag: null });
    expect(onbekend.status).toBe(404);
  });

  it('de beheerder van Heuvelstad ziet alleen Heuvelstad (BE-S2)', async () => {
    const antwoord = await vraag('GET', '/beheer/teams', await tokenVan(['beheerder'], 'heuvelstad'));
    expect(await antwoord.json()).toEqual({
      teams: [{ id: 'west', naam: 'Team West', domein: 'wmo', ontvangtNieuweZaken: false, leden: [] }],
    });
    const wijzig = await vraag('PUT', '/beheer/teams/noord/naam', await tokenVan(['beheerder'], 'heuvelstad'), {
      naam: 'Overgenomen',
    });
    expect(wijzig.status).toBe(404);
    expect(opslag.stand(vlietdorp).teams).toEqual([{ id: 'noord', naam: 'Team Noord', domein: 'wmo' }]);
  });

  it('POST /beheer/teams/:team/nieuwe-zaken: 422 zonder teamleider, 404 zonder team, 200 met het team (AUD-017)', async () => {
    const kies = async (team: string) =>
      vraag('POST', `/beheer/teams/${team}/nieuwe-zaken`, await tokenVan(['beheerder']));
    const geweigerd = await kies('noord');
    expect(geweigerd.status).toBe(422);
    expect(await geweigerd.json()).toMatchObject({ reden: 'team zonder teamleider' });
    expect((await kies('west')).status).toBe(404);
    opslag.stand(vlietdorp).leden.push({ team: 'noord', medewerker: FATIMA, rol: 'teamleider' });
    const gelukt = await kies('noord');
    expect(gelukt.status).toBe(200);
    expect(await gelukt.json()).toMatchObject({ id: 'noord', ontvangtNieuweZaken: true });
  });

  it('POST /beheer/teams: 201 met het nieuwe team', async () => {
    const antwoord = await vraag('POST', '/beheer/teams', await tokenVan(['beheerder']), { naam: 'Team Oost' });
    expect(antwoord.status).toBe(201);
    expect(await antwoord.json()).toEqual({
      id: 'nieuw-team',
      naam: 'Team Oost',
      domein: 'wmo',
      ontvangtNieuweZaken: false,
      leden: [],
    });
  });

  it('een fout in de inhoud: 422 met de reden als vaste waarde, en een auditregel', async () => {
    const antwoord = await vraag('PUT', '/beheer/teams/noord/naam', await tokenVan(['beheerder']), { naam: ' ' });
    expect(antwoord.status).toBe(422);
    expect(await antwoord.json()).toMatchObject({ statusCode: 422, reden: 'naam ongeldig' });
    expect(opslag.audit.map((a) => a.regel.handeling)).toEqual(['team hernoemen geweigerd']);
  });

  it('nog werk in dit team: 422 met alleen de reden, geen meldingen (BE-I1)', async () => {
    opslag.stand(vlietdorp).open[`noord|${FATIMA}`] = 3;
    const antwoord = await vraag('POST', '/beheer/teams/noord/leden/beeindigen', await tokenVan(['beheerder']), {
      medewerker: FATIMA,
      rol: 'consulent',
    });
    expect(antwoord.status).toBe(422);
    const json = (await antwoord.json()) as Record<string, unknown>;
    expect(json['reden']).toBe('nog werk in dit team');
    expect(JSON.stringify(json)).not.toMatch(/3/);
  });

  it('een onbekend team: 404 met een auditregel', async () => {
    const antwoord = await vraag('POST', '/beheer/teams/zuid/leden', await tokenVan(['beheerder']), {
      medewerker: FATIMA,
      rol: 'consulent',
    });
    expect(antwoord.status).toBe(404);
    expect(opslag.audit.map((a) => a.regel.handeling)).toEqual(['lid toevoegen geweigerd']);
  });

  it.each([
    ['een team-ID met een ongeldig teken', 'PUT', '/beheer/teams/no%20ord/naam', { naam: 'X' }],
    ['een medewerker-ID dat geen UUID is (BH4)', 'POST', '/beheer/medewerkers', { id: 'fatima', naam: 'X' }],
    ['een medewerker-ID in hoofdletters', 'PUT', `/beheer/medewerkers/${FATIMA.toUpperCase()}/naam`, { naam: 'X' }],
    ['een onbekende rol', 'POST', '/beheer/teams/noord/leden', { medewerker: FATIMA, rol: 'beheerder' }],
    ['een extra veld', 'POST', '/beheer/teams', { naam: 'X', id: 'eigen-id' }],
    ['geen naam', 'POST', '/beheer/teams', {}],
    ['een onbekend domein', 'GET', '/beheer/inrichting/ondertekening/schulden', undefined],
    ['een verdeelregel op wijk', 'POST', VERDEELREGEL, { ...OP_AANTAL, soort: 'wijk', versie: 0 }],
    ['een verdeelregel zonder de versie van het scherm', 'POST', VERDEELREGEL, OP_AANTAL],
    ['een verdeelregel zonder ingangsdag', 'POST', VERDEELREGEL, { soort: 'caseload', versie: 0 }],
    ['een onbekend veld bij de gevolgen', 'POST', `${VERDEELREGEL}/gevolgen`, { ...OP_AANTAL, versie: 0 }],
    ['intrekken zonder versie', 'POST', `${VERDEELREGEL}/intrekken`, { ingangsdag: '2027-03-01' }],
    ['een onbekende termijn', 'POST', '/beheer/inrichting/signaalgrenzen/wmo', { ...DRIE_WEKEN, versie: 0 }],
    ['een signaalgrens zonder de versie van het scherm', 'POST', SIGNAALGRENS, DRIE_WEKEN],
    ['een halve dag', 'POST', SIGNAALGRENS, { ...DRIE_WEKEN, dagen: 7.5, versie: 0 }],
    ['een wijkcode die geen wijkcode is', 'POST', '/beheer/inrichting/wijken/kreek', { ...BIJ_NOORD, versie: 0 }],
    ['een wijk zonder de versie van het scherm', 'POST', WIJK, BIJ_NOORD],
    ['een wijk zonder te zeggen welk team', 'POST', WIJK, { ingangsdag: '2027-03-01', versie: 0 }],
    ['een onbekende controle', 'POST', '/beheer/inrichting/controles/vier-ogen/gevolgen', VANAF_MAART],
    ['een controle zonder de versie van het scherm', 'POST', `${TOETS}/aanzetten`, VANAF_MAART],
    [
      'een controle uitzetten langs het aanzetten',
      'POST',
      `${TOETS}/aanzetten`,
      { ...VANAF_MAART, versie: 0, aan: false },
    ],
    ['aanzetten met een voorstel', 'POST', `${TOETS}/voorstellen`, { ...VOORSTEL, soort: 'aanzetten' }],
    ['een voorstel zonder waarom', 'POST', `${TOETS}/voorstellen`, { ...UITZETTEN, versie: 0 }],
    ['een nummer dat geen nummer is', 'POST', '/beheer/voorstellen/1e3/intrekken', {}],
    ['geen dag om in te trekken', 'POST', '/beheer/inrichting/ondertekening/wmo/intrekken', {}],
    [
      'een onbekende wijziging',
      'POST',
      '/beheer/inrichting/aanbod',
      { soort: 'aanbieder verwijderen', aanbieder: 'a' },
    ],
    ['een eigen ID voor een aanbieder', 'POST', '/beheer/inrichting/aanbod', { ...NIEUWE_AANBIEDER, id: 'eigen-id' }],
    [
      'een laatste dag die ontbreekt',
      'POST',
      '/beheer/inrichting/aanbod/gevolgen',
      { soort: 'laatste dag aanbieder', aanbieder: 'aanbieder-a' },
    ],
    [
      'een ingangsdag die niet bestaat',
      'POST',
      '/beheer/inrichting/ondertekening/wmo',
      { functie: 'X', mandaatbesluit: 'Y', ingangsdag: '2027-02-30' },
    ],
  ])('%s: 400 zonder auditregel', async (_omschrijving, methode, pad, body) => {
    expect((await vraag(methode, pad, await tokenVan(['beheerder']), body)).status).toBe(400);
    expect(opslag.actoren).toEqual([]);
    expect(opslag.audit).toEqual([]);
  });
});

describe('de goedkeurder (R-079)', () => {
  it.each([
    ['een nummer met een voorloopnul', '/beheer/voorstellen/01/goedkeuren', {}],
    ['goedkeuren met een andere dag', '/beheer/voorstellen/1/goedkeuren', VANAF_MAART],
    ['afwijzen zonder veld reden', '/beheer/voorstellen/1/afwijzen', {}],
  ])('%s: 400 zonder auditregel', async (_omschrijving, pad, body) => {
    expect((await vraag('POST', pad, await tokenVan(['goedkeurder']), body)).status).toBe(400);
    expect([opslag.actoren, opslag.audit]).toEqual([[], []]);
  });
});
