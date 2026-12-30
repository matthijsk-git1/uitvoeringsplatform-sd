import 'reflect-metadata';
import { type ModuleMetadata, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { pasInstellingenToe } from '../app-instellingen.js';
import { AuthenticatieModule } from '../authenticatie/authenticatie.module.js';
import { leesAuthenticatieConfiguratie } from '../authenticatie/configuratie.js';
import { AUDIENCE, KEYCLOAK_URL, maakTestSleutels, maakToken } from '../authenticatie/sleutels.testhulp.js';
import { TokenControle } from '../authenticatie/token-controle.js';
import { parseGemeente } from '../gemeente/gemeente.js';
import { LogModule } from '../log/log.module.js';
import { TESTBSN_A } from './bsn.testhulp.js';

const namen = ['vlietdorp', 'heuvelstad'] as const;
export type Testgemeente = (typeof namen)[number];

export interface Antwoord {
  readonly status: number;
  readonly body: unknown;
  readonly kop: Headers;
}

export interface TestApi {
  /** Een geldig token; een inwoner krijgt een BSN uit de testset. */
  token(sub: string, rollen: readonly string[], gemeente?: Testgemeente): Promise<string>;
  /** Een verzoek met of zonder token. Zonder `body` gaat er geen inhoud mee. */
  vraag(methode: string, pad: string, token?: string, body?: unknown): Promise<Antwoord>;
  sluit(): Promise<void>;
}

/** De controllers van een test over HTTP, met de echte guards en tokencontrole, voor twee gemeenten met elk een eigen sleutel. */
export async function startTestApi(deel: Pick<ModuleMetadata, 'controllers' | 'providers'>): Promise<TestApi> {
  @Module(deel)
  class TestModule {}

  const sleutels = await maakTestSleutels(namen);
  const gemeenten = namen.map((g) => parseGemeente(g, namen));
  const module = await Test.createTestingModule({ imports: [LogModule, AuthenticatieModule, TestModule] })
    .overrideProvider(TokenControle)
    .useValue(
      new TokenControle(
        leesAuthenticatieConfiguratie({ KEYCLOAK_URL, API_AUDIENCE: AUDIENCE }, gemeenten),
        sleutels.bron,
      ),
    )
    .compile();
  const app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  const basis = await app.getUrl();

  return {
    token: (sub, rollen, realm = 'vlietdorp') =>
      maakToken(sleutels, { realm, sub, rollen, ...(rollen.includes('inwoner') && { bsn: TESTBSN_A }) }),
    vraag: async (methode, pad, token, body) => {
      const antwoord = await fetch(`${basis}${pad}`, {
        method: methode,
        headers: {
          ...(token !== undefined && { authorization: `Bearer ${token}` }),
          ...(body !== undefined && { 'content-type': 'application/json' }),
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      });
      const tekst = await antwoord.text();
      return {
        status: antwoord.status,
        body: tekst === '' ? undefined : (JSON.parse(tekst) as unknown),
        kop: antwoord.headers,
      };
    },
    sluit: () => app.close(),
  };
}
