import 'reflect-metadata';
import {
  Controller,
  Get,
  type INestApplication,
  Module,
  NotFoundException,
  Post,
  Param,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AuthenticatieModule } from '../authenticatie/authenticatie.module.js';
import { leesAuthenticatieConfiguratie } from '../authenticatie/configuratie.js';
import { Publiek, Rollen } from '../authenticatie/decorators.js';
import {
  AUDIENCE,
  KEYCLOAK_URL,
  maakTestSleutels,
  maakToken,
  type TestSleutels,
} from '../authenticatie/sleutels.testhulp.js';
import { TokenControle } from '../authenticatie/token-controle.js';
import { parseGemeente } from '../gemeente/gemeente.js';
import { synthetischNummer } from '../testhulp/bsn.testhulp.js';
import { logtekst } from '../testhulp/log.testhulp.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import { MeldingBezet } from '../bezet/melding-bezet.js';
import { DatabaseOnbereikbaar } from '../gemeente/gemeente-databases.js';
import { LogModule } from './log.module.js';

// Een synthetisch nummer in de melding van een fout, zoals een databasefout met een waarde. Het mag nooit in de
// log komen, en ook niet naar de client.
const NUMMER = synthetischNummer();

class DatabaseFout extends Error {
  readonly code = '23505';
  constructor() {
    super(`duplicate key value violates unique constraint (bsn)=(${NUMMER})`);
    this.name = 'error';
  }
}

// Alleen voor deze test: routes die een bekende HTTP-fout of een onverwachte fout gooien.
@Controller('test')
class TestController {
  @Get('kapot')
  @Rollen('consulent')
  kapot(): never {
    throw new DatabaseFout();
  }

  @Post('kapot')
  @Rollen('consulent')
  async kapotNaDeBody(): Promise<never> {
    await new Promise((klaar) => setTimeout(klaar, 1));
    throw new DatabaseFout();
  }

  @Get('kapot-zonder-token')
  @Publiek()
  kapotZonderToken(): never {
    throw new TypeError(`ongeldig: ${NUMMER}`);
  }

  @Get('niet-gevonden/:id')
  @Rollen('consulent')
  nietGevonden(@Param('id') id: string): never {
    throw new NotFoundException(`Geen melding ${id}`);
  }

  @Get('ongeldig')
  @Rollen('consulent')
  ongeldig(): never {
    throw new UnprocessableEntityException({ fouten: ['veld ontbreekt'] });
  }

  @Get('onbereikbaar')
  @Rollen('consulent')
  onbereikbaar(): never {
    throw new DatabaseOnbereikbaar(Object.assign(new Error(`connect ${NUMMER}`), { code: 'ECONNREFUSED' }));
  }

  @Get('te-lang')
  @Rollen('consulent')
  teLang(): never {
    throw Object.assign(new Error(`canceling statement due to statement timeout: ${NUMMER}`), {
      name: 'error',
      code: '57014',
    });
  }

  @Get('bezet')
  @Rollen('consulent')
  bezet(): never {
    throw new MeldingBezet();
  }

  @Get('http-fout')
  @Publiek()
  httpFout(): never {
    // Zoals een fout uit `http-errors`: NestJS geeft de status en de melding door.
    throw Object.assign(new Error('Payload Too Large'), { status: 413, statusCode: 413, expose: true });
  }
}

@Module({ controllers: [TestController] })
class TestModule {}

const gemeenten = ['vlietdorp', 'heuvelstad'].map((g) => parseGemeente(g, ['vlietdorp', 'heuvelstad']));

let sleutels: TestSleutels;
let met: INestApplication;
let zonder: INestApplication;

async function start(metFilter: boolean): Promise<INestApplication> {
  const controle = new TokenControle(
    leesAuthenticatieConfiguratie({ KEYCLOAK_URL, API_AUDIENCE: AUDIENCE }, gemeenten),
    sleutels.bron,
  );
  const module = await Test.createTestingModule({
    imports: [AuthenticatieModule, TestModule, ...(metFilter ? [LogModule] : [])],
  })
    .overrideProvider(TokenControle)
    .useValue(controle)
    .compile();
  const app = module.createNestApplication({ logger: false });
  if (metFilter) pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  return app;
}

beforeAll(async () => {
  sleutels = await maakTestSleutels(['vlietdorp', 'heuvelstad']);
  met = await start(true);
  zonder = await start(false);
});

afterAll(async () => {
  await Promise.all([met.close(), zonder.close()]);
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Wat de client krijgt: status, type en body. */
async function antwoord(app: INestApplication, pad: string, token?: string) {
  const r = await fetch(`${await app.getUrl()}${pad}`, token ? { headers: { authorization: `Bearer ${token}` } } : {});
  return { status: r.status, type: r.headers.get('content-type'), body: await r.text() };
}

/** Vangt wat naar stdout en stderr gaat, via console. */
function vangLog() {
  const regels: string[] = [];
  for (const methode of ['log', 'warn', 'error'] as const) {
    vi.spyOn(console, methode).mockImplementation((...args: unknown[]) => {
      regels.push(args.map(String).join(' '));
    });
  }
  return regels;
}

const consulent = () => maakToken(sleutels, { realm: 'heuvelstad', rollen: ['consulent'] });

describe('het filter verandert het antwoord aan de client niet', () => {
  const gevallen: { naam: string; pad: string; token?: 'consulent' | 'zonder-rol' }[] = [
    { naam: 'zonder token (401)', pad: '/test/kapot' },
    { naam: 'verkeerde rol (403)', pad: '/test/kapot', token: 'zonder-rol' },
    { naam: 'onbekende route (404)', pad: '/test/bestaat-niet', token: 'consulent' },
    { naam: 'NotFoundException (404)', pad: '/test/niet-gevonden/M-1', token: 'consulent' },
    { naam: 'UnprocessableEntityException (422)', pad: '/test/ongeldig', token: 'consulent' },
    { naam: 'fout in de stijl van http-errors (413)', pad: '/test/http-fout' },
    { naam: 'onverwachte fout (500)', pad: '/test/kapot', token: 'consulent' },
    { naam: 'onverwachte fout zonder token (500)', pad: '/test/kapot-zonder-token' },
  ];

  for (const { naam, pad, token } of gevallen) {
    it(naam, async () => {
      vangLog();
      const t =
        token === 'consulent'
          ? await consulent()
          : token === 'zonder-rol'
            ? await maakToken(sleutels, { realm: 'heuvelstad', rollen: ['offline_access'] })
            : undefined;

      const metFilter = await antwoord(met, pad, t);
      const zonderFilter = await antwoord(zonder, pad, t);

      expect(metFilter).toEqual(zonderFilter);
      expect(metFilter.body).not.toContain(NUMMER);
    });
  }
});

describe('elke regel bij een verzoek draagt het verzoeknummer (AUD-009)', () => {
  it('het nummer dat de BFF stuurde, ook bij een verzoek met een body, en waar in de code het misging', async () => {
    const regels = vangLog();
    const headers = { authorization: `Bearer ${await consulent()}`, 'x-verzoeknummer': '7K2M-Q9XD-4TWH' };
    await fetch(`${await met.getUrl()}/test/kapot`, { headers });
    await fetch(`${await met.getUrl()}/test/kapot`, {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ tekst: 'x'.repeat(50_000) }),
    });

    expect(regels).toHaveLength(2);
    for (const regel of regels) {
      expect(JSON.parse(regel)).toMatchObject({
        niveau: 'fout',
        verzoek: '7K2M-Q9XD-4TWH',
        plek: [expect.stringMatching(/^log\/onverwachte-fout\.filter\.test\.ts:\d+$/)],
      });
    }
  });

  it('zonder nummer, of met iets anders in de kop, maakt de API er zelf een', async () => {
    const regels = vangLog();
    for (const kop of [{}, { 'x-verzoeknummer': NUMMER }]) {
      await fetch(`${await met.getUrl()}/test/kapot-zonder-token`, { headers: kop });
    }
    expect(regels.join()).not.toContain(NUMMER);
    const nummers = regels.map((regel) => (JSON.parse(regel) as { verzoek: string }).verzoek);
    expect(nummers).toEqual([expect.stringMatching(/^(\w{4}-?){3}$/), expect.stringMatching(/^(\w{4}-?){3}$/)]);
    expect(nummers[0]).not.toBe(nummers[1]);
  });
});

describe('het filter logt een onverwachte fout met de gemeente en de foutnaam (ADR-0003, I7)', () => {
  it('met token: één regel met de gemeente uit het token, de route en de naam en code van de fout', async () => {
    const regels = vangLog();

    await antwoord(met, '/test/kapot', await consulent());

    expect(regels.map(logtekst)).toEqual(['heuvelstad: onverwachte fout bij GET /test/kapot: error (23505)']);
  });

  it('zonder token: de gemeente is "-"', async () => {
    const regels = vangLog();

    await antwoord(met, '/test/kapot-zonder-token');

    expect(regels.map(logtekst)).toEqual(['-: onverwachte fout bij GET /test/kapot-zonder-token: TypeError']);
  });

  it('nooit de melding van de fout', async () => {
    const regels = vangLog();

    await antwoord(met, '/test/kapot', await consulent());
    await antwoord(met, '/test/kapot-zonder-token');

    expect(regels.join('\n')).not.toContain(NUMMER);
    expect(regels.join('\n')).not.toContain('duplicate');
  });

  it('MeldingBezet: een waarschuwing met de gemeente en de route, geen fout', async () => {
    const regels = vangLog();

    await antwoord(met, '/test/bezet', await consulent());

    expect(regels.map(logtekst)).toEqual(['heuvelstad: melding bezet (lock_timeout) bij GET /test/bezet']);
  });

  it('een bekende HTTP-fout logt niets', async () => {
    const regels = vangLog();

    await antwoord(met, '/test/kapot');
    await antwoord(met, '/test/niet-gevonden/M-1', await consulent());
    await antwoord(met, '/test/ongeldig', await consulent());
    await antwoord(met, '/test/bestaat-niet', await consulent());

    expect(regels.map(logtekst)).toEqual([]);
  });
});

describe('MeldingBezet wordt 503 met Retry-After (ADR-0033, aanvulling 2026-11-14)', () => {
  it('503, Retry-After: 2 en een korte melding; geen 500', async () => {
    vangLog();
    const r = await fetch(`${await met.getUrl()}/test/bezet`, {
      headers: { authorization: `Bearer ${await consulent()}` },
    });

    expect(r.status).toBe(503);
    expect(r.headers.get('retry-after')).toBe('2');
    expect(await r.json()).toEqual({ statusCode: 503, message: 'Even bezet, probeer het zo opnieuw' });
  });

  it('zonder token blijft het 401: de rol en het token gaan voor', async () => {
    vangLog();
    expect((await antwoord(met, '/test/bezet')).status).toBe(401);
  });
});

describe('een query die te lang duurt wordt 503 met Retry-After (AUD-049; ADR-0033, aanvulling 2026-12-25)', () => {
  it('dezelfde tekst als bij een lock, Retry-After: 30, en een regel in de log zonder de melding van de fout', async () => {
    const regels = vangLog();
    const r = await fetch(`${await met.getUrl()}/test/te-lang`, {
      headers: { authorization: `Bearer ${await consulent()}` },
    });

    expect(r.status).toBe(503);
    expect(r.headers.get('retry-after')).toBe('30');
    expect(await r.json()).toEqual({ statusCode: 503, message: 'Even bezet, probeer het zo opnieuw' });
    expect(regels.map(logtekst)).toEqual([
      'heuvelstad: query duurde te lang en is gestopt bij GET /test/te-lang: error (57014)',
    ]);
  });
});

describe('DatabaseOnbereikbaar wordt 503 met Retry-After (AUD-007; ADR-0014, aanvulling 2026-12-23)', () => {
  it('503, Retry-After: 30 en een neutrale melding; de log noemt de gemeente, de route en de code', async () => {
    const regels = vangLog();
    const r = await fetch(`${await met.getUrl()}/test/onbereikbaar`, {
      headers: { authorization: `Bearer ${await consulent()}` },
    });

    expect(r.status).toBe(503);
    expect(r.headers.get('retry-after')).toBe('30');
    expect(await r.json()).toEqual({ statusCode: 503, message: 'Nu niet beschikbaar, probeer het later opnieuw' });
    expect(regels.map(logtekst)).toEqual([
      'heuvelstad: database onbereikbaar bij GET /test/onbereikbaar: DatabaseOnbereikbaar (ECONNREFUSED)',
    ]);
  });
});
