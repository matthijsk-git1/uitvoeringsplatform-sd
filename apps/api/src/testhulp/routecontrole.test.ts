import { describe, expect, it } from 'vitest';
import { ontbrekendeTests, type Verzoek } from './routecontrole.testhulp.js';
import type { Route } from './routes.testhulp.js';

// De controle zelf getest (LES-0003): elke fout apart, met de naam van de route.
const route = (methode: string, pad: string, over: Partial<Route> = {}): Route => ({
  naam: 'TestController.test',
  route: `${methode} ${pad}`,
  methode,
  pad,
  publiek: false,
  rollen: ['consulent'],
  toegangInUseCase: false,
  ...over,
});
const verzoek = (over: Partial<Verzoek> = {}): Verzoek => ({
  methode: 'GET',
  pad: '/zaken/Z-1',
  status: 200,
  realm: 'vlietdorp',
  ...over,
});
const ZAAK = route('GET', '/zaken/:id', { rollen: undefined, toegangInUseCase: true });
const ELDERS = verzoek({ realm: 'heuvelstad', status: 404 });
const controleer = (routes: Route[], verzoeken: Verzoek[], integratietest: Record<string, string> = {}) =>
  ontbrekendeTests(routes, verzoeken, integratietest, (bestand) => bestand === 'zaken.integratie.test.ts');

describe('elke route heeft een test over HTTP (#624)', () => {
  it('een route met een antwoord, een weigering en een andere gemeente: niets te melden', () => {
    expect(controleer([ZAAK], [verzoek(), ELDERS])).toEqual([]);
  });

  it('een route die geen test aanroept', () => {
    expect(controleer([ZAAK, route('POST', '/nieuw')], [verzoek(), ELDERS])).toEqual([
      'POST /nieuw: geen test over HTTP die de use case bereikt',
    ]);
  });

  it.each([
    ['zonder token', { realm: null, status: 401 }],
    ['met een ongeldig token', { status: 401 }],
    ['met een verkeerde rol', { status: 403 }],
    ['met een vormfout', { status: 400 }],
    ['met een storing', { status: 500 }],
    ['met een andere methode', { methode: 'POST' }],
    ['op een langer pad', { pad: '/zaken/Z-1/brief' }],
  ])('een verzoek %s telt niet', (_omschrijving, over) => {
    expect(controleer([ZAAK], [verzoek(over)])).toEqual([
      'GET /zaken/:id: geen test over HTTP die de use case bereikt',
    ]);
  });

  it('niemand die er niet bij mag, of niemand van een andere gemeente', () => {
    expect(controleer([ZAAK], [verzoek(), { ...ELDERS, status: 200 }])).toEqual([
      'GET /zaken/:id: geen test met iemand die er niet bij mag (404)',
    ]);
    expect(controleer([ZAAK], [verzoek(), verzoek({ status: 404 })])).toEqual([
      'GET /zaken/:id: geen test vanuit een andere gemeente',
    ]);
  });

  it('een verzoek op een vast pad telt niet voor de route met een parameter', () => {
    const vast = [verzoek({ pad: '/zaken/afgerond' }), { ...ELDERS, pad: '/zaken/afgerond' }];
    expect(controleer([ZAAK, route('GET', '/zaken/afgerond')], vast)).toEqual([
      'GET /zaken/:id: geen test over HTTP die de use case bereikt',
    ]);
  });

  it('een publieke route hoeft niets', () => {
    expect(controleer([route('GET', '/health', { publiek: true, rollen: undefined })], [])).toEqual([]);
  });

  it('bij de integratietests: het bestand en de route bestaan', () => {
    expect(controleer([ZAAK], [], { 'GET /zaken/:id': 'zaken.integratie.test.ts' })).toEqual([]);
    expect(controleer([ZAAK], [], { 'GET /zaken/:id': 'weg.integratie.test.ts' })).toEqual([
      'GET /zaken/:id: de integratietest weg.integratie.test.ts bestaat niet',
    ]);
    expect(controleer([], [], { 'GET /weg': 'zaken.integratie.test.ts' })).toEqual([
      'GET /weg: staat bij de integratietests, maar bestaat niet',
    ]);
  });
});
