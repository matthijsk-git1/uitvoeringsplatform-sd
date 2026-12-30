import 'reflect-metadata';
import { readdirSync, readFileSync } from 'node:fs';
import { Controller, Get, Global, type INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { pasInstellingenToe } from '../app-instellingen.js';
import { parseGemeente } from '../gemeente/gemeente.js';
import { Beschikbaarheid } from '../gemeente/beschikbaarheid.js';
import { GezondheidModule } from '../gezondheid/gezondheid.module.js';
import { type Inlogopslag, InlogVastleggen } from '../ik/application/inlog-vastleggen.js';
import { IkController } from '../ik/ik.controller.js';
import { LogModule } from '../log/log.module.js';
import { AuthenticatieModule } from './authenticatie.module.js';
import { leesAuthenticatieConfiguratie } from './configuratie.js';
import { Rollen, ToegangInUseCase } from './decorators.js';
import { AUDIENCE, KEYCLOAK_URL, maakTestSleutels, maakToken, type TestSleutels } from './sleutels.testhulp.js';
import { TokenControle } from './token-controle.js';
import { TESTBSN_A } from '../testhulp/bsn.testhulp.js';

/** De realmrollen die de testgebruikers in de realm-exports hebben (infra/keycloak/realms/). */
function rollenVanTestgebruikers(): string[] {
  const map = new URL('../../../../infra/keycloak/realms/', import.meta.url);
  const rollen = readdirSync(map)
    .filter((naam) => naam.endsWith('.json'))
    .map((naam) => JSON.parse(readFileSync(new URL(naam, map), 'utf8')) as { users?: { realmRoles?: string[] }[] })
    .flatMap((realm) => (realm.users ?? []).flatMap((gebruiker) => gebruiker.realmRoles ?? []));
  return [...new Set(rollen)].sort();
}

// Alleen voor deze test: een route die alleen consulenten mogen, een zonder @Rollen, en een waar de
// use case de rol controleert (ADR-0020).
@Controller('test')
class TestController {
  @Get('alleen-consulent')
  @Rollen('consulent')
  alleenConsulent(): { ok: true } {
    return { ok: true };
  }

  @Get('zonder-rollen')
  zonderRollen(): { ok: true } {
    return { ok: true };
  }

  @Get('toegang-in-use-case')
  @ToegangInUseCase()
  toegangInUseCase(): { ok: true } {
    return { ok: true };
  }

  @Get('kapot')
  @ToegangInUseCase()
  kapot(): never {
    throw new Error('onverwacht');
  }
}

@Module({ controllers: [TestController] })
class TestModule {}

/** De gemeenten waarvan het schema in een test achterloopt. */
const schemaLooptAchter = new Set<string>();

/** Zoals `GemeenteModule` (globaal): elke gemeente is te bedienen, tenzij de test iets anders zegt. */
@Global()
@Module({
  providers: [
    {
      provide: Beschikbaarheid,
      useValue: {
        standen: async () => new Map([['vlietdorp', 'beschikbaar']]),
        schemaPast: async (gemeente: string) => !schemaLooptAchter.has(gemeente),
      },
    },
  ],
  exports: [Beschikbaarheid],
})
class NepGemeenteModule {}

/** Wie er inlogde, per gemeente (AUD-018); `inlogValtUit` laat de opslag falen, zoals zonder database. */
const ingelogd: string[] = [];
let inlogValtUit = false;
const inlogopslag: Inlogopslag = {
  legEersteInlogVast: async (gemeente, medewerker) => {
    if (inlogValtUit) throw new Error('geen verbinding');
    ingelogd.push(`${gemeente}: ${medewerker}`);
  },
};

/** `GET /ik` zonder de database van een gemeente. */
@Module({
  controllers: [IkController],
  providers: [{ provide: InlogVastleggen, useValue: new InlogVastleggen(inlogopslag, { fout: () => {} }) }],
})
class IkModule {}

const gemeenten = ['vlietdorp', 'heuvelstad'].map((g) => parseGemeente(g, ['vlietdorp', 'heuvelstad']));

let sleutels: TestSleutels;
let app: INestApplication;
let basis: string;

beforeAll(async () => {
  sleutels = await maakTestSleutels(['vlietdorp', 'heuvelstad']);
  const controle = new TokenControle(
    leesAuthenticatieConfiguratie({ KEYCLOAK_URL, API_AUDIENCE: AUDIENCE }, gemeenten),
    sleutels.bron,
  );
  const module = await Test.createTestingModule({
    imports: [AuthenticatieModule, NepGemeenteModule, GezondheidModule, IkModule, LogModule, TestModule],
  })
    .overrideProvider(TokenControle)
    .useValue(controle)
    .compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
});

afterAll(async () => {
  await app.close();
});

const vraag = async (pad: string, token?: string) =>
  fetch(`${basis}${pad}`, token ? { headers: { authorization: `Bearer ${token}` } } : undefined);

describe('guards', () => {
  it('/health blijft publiek: 200 zonder token', async () => {
    expect((await vraag('/health')).status).toBe(200);
  });

  it('/gereed is publiek: 200 zonder token, ook met een ongeldig token (besluit 3)', async () => {
    expect((await vraag('/gereed')).status).toBe(200);
    expect((await vraag('/gereed', 'ongeldig')).status).toBe(200);
  });

  it('GET /ik zonder token: 401', async () => {
    expect((await vraag('/ik')).status).toBe(401);
  });

  it('GET /ik met een geldig token: 200 met id, gemeente en rollen, zonder persoonsgegevens', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['consulent'], sub: 'u-fatima' });
    const antwoord = await vraag('/ik', token);

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ id: 'u-fatima', gemeente: 'vlietdorp', rollen: ['consulent'] });
  });

  it('GET /ik legt vast dat de medewerker inlogde, in de eigen gemeente; van een inwoner en zonder geldig token niets (AUD-018)', async () => {
    ingelogd.length = 0;
    await vraag('/ik', await maakToken(sleutels, { realm: 'heuvelstad', rollen: ['consulent'], sub: 'u-iris' }));
    await vraag(
      '/ik',
      await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['inwoner'], sub: 'u-kees', bsn: TESTBSN_A }),
    );
    await vraag('/ik', 'ongeldig');

    expect(ingelogd).toEqual(['heuvelstad: u-iris']);
  });

  it('GET /ik blijft werken als het vastleggen mislukt: anders kan niemand inloggen (AUD-018)', async () => {
    inlogValtUit = true;
    const antwoord = await vraag('/ik', await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['consulent'] }));
    inlogValtUit = false;

    expect(antwoord.status).toBe(200);
  });

  it.each(['beheerder', 'goedkeurder'])(
    'een %s op GET /ik: 200, anders weigert de BFF van de werkplek het inloggen (R-023, ADR-0035; R-079)',
    async (rol) => {
      const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: [rol], sub: 'u-bram' });
      const antwoord = await vraag('/ik', token);

      expect(antwoord.status).toBe(200);
      expect(await antwoord.json()).toEqual({ id: 'u-bram', gemeente: 'vlietdorp', rollen: [rol] });
    },
  );

  // De BFF toetst na het inloggen de rol via GET /ik en weigert bij een 403 (ADR-0026): een rol die een testgebruiker in
  // de realm heeft maar die /ik niet toelaat, kan niet inloggen. Dat zag geen test met een nagebootste BFF (LES-0019).
  it.each(rollenVanTestgebruikers())('elke rol van een testgebruiker in de realms op GET /ik: %s, 200', async (rol) => {
    const token = await maakToken(sleutels, {
      realm: 'vlietdorp',
      rollen: [rol],
      ...(rol === 'inwoner' ? { bsn: TESTBSN_A } : {}),
    });

    expect((await vraag('/ik', token)).status).toBe(200);
  });

  it('GET /ik met een token zonder consulent-, teamleider-, inwoner- of beheerdersrol: 403', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['offline_access'] });

    expect((await vraag('/ik', token)).status).toBe(403);
  });

  it('een route voor alleen consulenten: 403 voor een teamleider', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['teamleider'] });

    expect((await vraag('/test/alleen-consulent', token)).status).toBe(403);
  });

  it('een route zonder @Rollen en zonder @Publiek: 403, ook met een geldig token (bij twijfel weigeren)', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['consulent', 'teamleider'] });

    expect((await vraag('/test/zonder-rollen', token)).status).toBe(403);
  });

  it('een route met @ToegangInUseCase: door de guard met elk geldig token, ook zonder rol; de use case beslist', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['offline_access'] });

    expect((await vraag('/test/toegang-in-use-case', token)).status).toBe(200);
  });

  it('een inwoner op een route met @ToegangInUseCase: 403, die routes zijn voor de werkplek (ADR-0025)', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['inwoner'], bsn: TESTBSN_A });

    expect((await vraag('/test/toegang-in-use-case', token)).status).toBe(403);
  });

  it('een inwoner op GET /ik: 200 met id, gemeente en rollen, zonder het BSN (ADR-0026)', async () => {
    const token = await maakToken(sleutels, {
      realm: 'vlietdorp',
      rollen: ['inwoner'],
      sub: 'u-kees',
      bsn: TESTBSN_A,
    });
    const antwoord = await vraag('/ik', token);

    expect(antwoord.status).toBe(200);
    const tekst = await antwoord.text();
    expect(JSON.parse(tekst)).toEqual({ id: 'u-kees', gemeente: 'vlietdorp', rollen: ['inwoner'] });
    expect(tekst).not.toContain(TESTBSN_A);
  });

  // AUD-048 (ADR-0014, aanvulling 2026-12-23): niet half werken met een schema dat ouder is dan de code.
  describe('het schema van een gemeente loopt achter op de code', () => {
    beforeEach(() => void schemaLooptAchter.add('vlietdorp'));
    afterEach(() => schemaLooptAchter.clear());

    it('elk verzoek van die gemeente: 503 met Retry-After, zonder reden; de andere gemeente werkt', async () => {
      const antwoord = await vraag('/ik', await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['consulent'] }));

      expect(antwoord.status).toBe(503);
      expect(antwoord.headers.get('retry-after')).toBe('30');
      expect(await antwoord.json()).toEqual({
        statusCode: 503,
        message: 'Nu niet beschikbaar, probeer het later opnieuw',
      });
      const ander = await vraag('/ik', await maakToken(sleutels, { realm: 'heuvelstad', rollen: ['consulent'] }));
      expect(ander.status).toBe(200);
    });

    it('zonder token of met de verkeerde rol blijft het 401 en 403, en de openbare routes blijven 200', async () => {
      const zonderRol = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['offline_access'] });
      expect((await vraag('/ik')).status).toBe(401);
      expect((await vraag('/ik', zonderRol)).status).toBe(403);
      expect((await vraag('/health')).status).toBe(200);
      expect((await vraag('/gereed')).status).toBe(200);
    });
  });

  it('een route met @ToegangInUseCase zonder token: 401', async () => {
    expect((await vraag('/test/toegang-in-use-case')).status).toBe(401);
  });

  // Op elk antwoord, ook een fout en een route die niet bestaat (dreigingsmodel verslag I5, VS1).
  it('Cache-Control: no-store op elk antwoord: 200, 401, 403, 404 en 500', async () => {
    const consulent = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['consulent'] });
    const zonderRol = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['offline_access'] });
    const antwoorden = [
      await vraag('/health'),
      await vraag('/ik', consulent),
      await vraag('/ik'),
      await vraag('/ik', zonderRol),
      await vraag('/bestaat-niet', consulent),
      await vraag('/test/kapot', consulent),
    ];

    expect(antwoorden.map((a) => [a.status, a.headers.get('cache-control')])).toEqual([
      [200, 'no-store'],
      [200, 'no-store'],
      [401, 'no-store'],
      [403, 'no-store'],
      [404, 'no-store'],
      [500, 'no-store'],
    ]);
  });

  it('verstuurt geen X-Powered-By', async () => {
    expect((await vraag('/health')).headers.get('x-powered-by')).toBeNull();
  });
});
