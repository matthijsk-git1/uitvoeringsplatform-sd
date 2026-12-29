import 'reflect-metadata';
import { type INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import { parseGemeente } from '../gemeente/gemeente.js';
import { TESTBSN_A } from '../testhulp/bsn.testhulp.js';
import { TELT_NIET } from '../testhulp/routecontrole.testhulp.js';
import { controllersVan, routesVan } from '../testhulp/routes.testhulp.js';
import { AuthenticatieModule } from './authenticatie.module.js';
import { leesAuthenticatieConfiguratie } from './configuratie.js';
import { AUDIENCE, KEYCLOAK_URL, maakTestSleutels, maakToken, type TestSleutels } from './sleutels.testhulp.js';
import { BEHEERDERSROL, GOEDKEURDERSROL, MEDEWERKERSROLLEN, TokenControle } from './token-controle.js';

// Elke route van de app over HTTP met de echte guards (security.md): zonder token of met een vervalst token 401, met elke rol die er niet
// hoort 403, en dan is er geen use case aangeroepen. De routes komen uit de metadata, dus een nieuwe route doet vanzelf mee. Wat een use
// case zelf beslist (toewijzing, team, gemeente), staat in de test van de controller; dat die er is, bewaakt
// testhulp/routecontrole.testhulp.ts.
const namen = ['vlietdorp', 'heuvelstad'];
const ROLLEN = [...MEDEWERKERSROLLEN, 'inwoner', BEHEERDERSROL, GOEDKEURDERSROL];
const ROUTES = routesVan(AppModule).filter((r) => !r.publiek);

/** Elke use case die een verzoek bereikte. */
const bereikt: string[] = [];
/** In plaats van elke use case: onthoudt dat hij is aangeroepen en faalt (500). */
const nepUseCase = () =>
  new Proxy(
    {},
    {
      get: (_doel, naam) =>
        // NestJS vraagt naar `then` en naar zijn eigen haken (`onModuleInit` en zo).
        typeof naam === 'symbol' || naam === 'then' || /^(on|before)[A-Z]/.test(naam)
          ? undefined
          : () => {
              bereikt.push(naam);
              throw new Error('Geen echte use case');
            },
    },
  );

@Module({ controllers: controllersVan(AppModule) as never[] })
class AlleControllers {}

let sleutels: TestSleutels;
let app: INestApplication;
let basis: string;
const tokens = new Map<string, string>();

beforeAll(async () => {
  sleutels = await maakTestSleutels(namen);
  const controle = new TokenControle(
    leesAuthenticatieConfiguratie(
      { KEYCLOAK_URL, API_AUDIENCE: AUDIENCE },
      namen.map((g) => parseGemeente(g, namen)),
    ),
    sleutels.bron,
  );
  const module = await Test.createTestingModule({ imports: [AuthenticatieModule, AlleControllers] })
    .useMocker(nepUseCase)
    .overrideProvider(TokenControle)
    .useValue(controle)
    .compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
  for (const rol of ROLLEN) {
    const bsn = rol === 'inwoner' ? { bsn: TESTBSN_A } : {};
    tokens.set(rol, await maakToken(sleutels, { realm: 'vlietdorp', rollen: [rol], ...bsn }));
  }
});

afterAll(async () => {
  await app?.close();
});

beforeEach(() => {
  bereikt.length = 0;
});

async function vraag(methode: string, pad: string, token?: string): Promise<number> {
  const antwoord = await fetch(`${basis}${pad.replace(/:[^/]+/g, 'X-1')}`, {
    method: methode,
    headers: { [TELT_NIET]: 'ja', ...(token !== undefined && { authorization: `Bearer ${token}` }) },
  });
  await antwoord.arrayBuffer();
  return antwoord.status;
}

describe('toegang tot elke route', () => {
  it.each(ROUTES)('$route: zonder token en met een vervalst token 401', async ({ methode, pad, rollen }) => {
    const vervalst = await maakToken(sleutels, {
      realm: 'vlietdorp',
      sleutelVan: 'heuvelstad',
      rollen: [rollen?.find((rol) => rol !== 'inwoner') ?? 'consulent'],
    });

    expect([await vraag(methode, pad), await vraag(methode, pad, vervalst)]).toEqual([401, 401]);
    expect(bereikt).toEqual([]);
  });

  it.each(ROUTES)('$route: 403 voor elke rol die er niet hoort', async ({ methode, pad, rollen, toegangInUseCase }) => {
    // Bij @ToegangInUseCase beslist de use case over een medewerker (404, ADR-0020); een inwoner komt er nooit (ADR-0025).
    const magLangs = (rol: string) => (toegangInUseCase ? rol !== 'inwoner' : rollen?.includes(rol) === true);

    for (const rol of ROLLEN.filter((r) => !magLangs(r))) {
      expect([rol, await vraag(methode, pad, tokens.get(rol))]).toEqual([rol, 403]);
    }
    expect(bereikt).toEqual([]);

    // De tegenproef: wie er wel hoort, komt langs de guards. Wat daarna volgt (vaak 400 zonder body), telt hier niet.
    for (const rol of ROLLEN.filter(magLangs)) {
      expect([401, 403]).not.toContain(await vraag(methode, pad, tokens.get(rol)));
    }
  });
});
