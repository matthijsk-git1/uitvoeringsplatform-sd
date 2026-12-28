import 'reflect-metadata';
import { BadGatewayException, Controller, Get, type INestApplication, Module, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { pasInstellingenToe } from '../app-instellingen.js';
import { type Identiteitsaanbieder, SESSIES } from '../auth/poorten.js';
import { InMemorySessieOpslag } from '../sessie/sessie-opslag.js';
import { SessieService } from '../sessie/sessie.service.js';

// Het foutfilter van de BFF (besluit B9, #196 punt 3; ADR-0003, dreigingsmodel I7), zoals in de API. Een synthetisch
// adres in de melding van een fout, zoals een antwoord van Keycloak of de API: het mag nooit in de log komen, en ook
// niet naar de browser.
const ADRES = 'test-inwoner@voorbeeld.example';

class KeycloakFout extends Error {
  readonly code = 'OAUTH_RESPONSE_IS_NOT_CONFORM';
  constructor() {
    super(`onverwacht antwoord voor ${ADRES}`);
    this.name = 'ResponseBodyError';
  }
}

@Controller('test')
class TestController {
  @Get('kapot')
  kapot(): never {
    throw new KeycloakFout();
  }

  @Get('niet-gevonden')
  nietGevonden(): never {
    throw new NotFoundException();
  }

  @Get('api-weg')
  apiWeg(): never {
    throw new BadGatewayException();
  }

  @Get('http-fout')
  httpFout(): never {
    // Zoals een fout uit `http-errors` (de body-parser): NestJS geeft de status en de melding door.
    throw Object.assign(new Error('Payload Too Large'), { status: 413, statusCode: 413, expose: true });
  }
}

const opslag = new InMemorySessieOpslag(() => 1_000_000);
const sessies = new SessieService({} as Identiteitsaanbieder, opslag, () => 1_000_000, 'werkplek_sessie');

@Module({ controllers: [TestController], providers: [{ provide: SESSIES, useValue: sessies }] })
class TestModule {}

let met: INestApplication;
let zonder: INestApplication;
let cookie: string;

async function start(metFilter: boolean): Promise<INestApplication> {
  const module = await Test.createTestingModule({ imports: [TestModule] }).compile();
  const app = module.createNestApplication({ logger: false });
  if (metFilter) pasInstellingenToe(app, { app: 'werkplek', vertrouwdeProxyHops: 0 });
  await app.listen(0, '127.0.0.1');
  return app;
}

beforeAll(async () => {
  met = await start(true);
  zonder = await start(false);
  cookie = `werkplek_sessie=${opslag.maak({ gemeente: 'heuvelstad', accessToken: 't', accessVerlooptOp: 2_000_000 })}`;
});

afterAll(async () => {
  await Promise.all([met.close(), zonder.close()]);
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Wat de browser krijgt: status, type en body. */
async function antwoord(app: INestApplication, pad: string, metSessie = false) {
  const r = await fetch(`${await app.getUrl()}${pad}`, metSessie ? { headers: { cookie } } : {});
  return { status: r.status, type: r.headers.get('content-type'), body: await r.text() };
}

/** Vangt wat naar stdout en stderr gaat, via console. */
function vangRuweLog(vorm: (regel: string) => string = String) {
  const regels: string[] = [];
  for (const methode of ['log', 'warn', 'error'] as const) {
    vi.spyOn(console, methode).mockImplementation((...args: unknown[]) => {
      regels.push(vorm(args.map(String).join(' ')));
    });
  }
  return regels;
}

/** Hetzelfde, met per regel alleen de gemeente, de tekst en de soort van de fout. */
const vangLog = () =>
  vangRuweLog((regel) => {
    const { gemeente, tekst, soort } = JSON.parse(regel) as Record<string, string>;
    return `${gemeente}: ${tekst}: ${soort}`;
  });

describe('het filter verandert het antwoord aan de browser niet', () => {
  for (const pad of ['/test/kapot', '/test/niet-gevonden', '/test/api-weg', '/test/http-fout', '/test/bestaat-niet']) {
    it(pad, async () => {
      vangLog();
      const metFilter = await antwoord(met, pad, true);
      expect(metFilter).toEqual(await antwoord(zonder, pad, true));
      expect(metFilter.body).not.toContain(ADRES);
    });
  }
});

describe('het filter logt een onverwachte fout met de gemeente en de foutnaam (ADR-0003, I7)', () => {
  it('met sessie: één regel met de gemeente uit de sessie, de route en de naam en code van de fout', async () => {
    const regels = vangLog();
    await antwoord(met, '/test/kapot', true);
    expect(regels).toEqual([
      'heuvelstad: onverwachte fout bij GET /test/kapot: ResponseBodyError (OAUTH_RESPONSE_IS_NOT_CONFORM)',
    ]);
  });

  it('zonder sessie, of met een onbekend cookie: de gemeente is "-"', async () => {
    const regels = vangLog();
    await antwoord(met, '/test/kapot');
    await fetch(`${await met.getUrl()}/test/kapot`, { headers: { cookie: 'werkplek_sessie=onbekend' } });
    expect(regels).toEqual([
      '-: onverwachte fout bij GET /test/kapot: ResponseBodyError (OAUTH_RESPONSE_IS_NOT_CONFORM)',
      '-: onverwachte fout bij GET /test/kapot: ResponseBodyError (OAUTH_RESPONSE_IS_NOT_CONFORM)',
    ]);
  });

  it('het verzoeknummer in de regel is het nummer dat de browser krijgt (AUD-009)', async () => {
    const regels = vangRuweLog();
    const r = await fetch(`${await met.getUrl()}/test/kapot`, { headers: { 'x-verzoeknummer': 'AAAA-AAAA-AAAA' } });
    const nummer = r.headers.get('x-verzoeknummer');
    expect(nummer).toMatch(/^(\w{4}-?){3}$/);
    expect(nummer).not.toBe('AAAA-AAAA-AAAA');
    expect(regels.map((regel) => (JSON.parse(regel) as { verzoek?: string }).verzoek)).toEqual([nummer]);
  });

  it('nooit de melding of de stack van de fout', async () => {
    const regels = vangRuweLog();
    await antwoord(met, '/test/kapot', true);
    expect(regels.join('\n')).not.toContain(ADRES);
    expect(regels.join('\n')).not.toContain('    at ');
  });

  it('een bekende HTTP-fout logt niets', async () => {
    const regels = vangLog();
    await antwoord(met, '/test/niet-gevonden', true);
    await antwoord(met, '/test/api-weg', true);
    await antwoord(met, '/test/bestaat-niet', true);
    expect(regels).toEqual([]);
  });
});
