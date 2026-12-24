import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { pasInstellingenToe } from '../app-instellingen.js';
import { leesConfiguratie } from '../configuratie.js';
import { InMemorySessieOpslag } from '../sessie/sessie-opslag.js';
import { AuthModule } from './auth.module.js';
import type { Api, Identiteitsaanbieder, Inlog, Tokens } from './poorten.js';
import { Snelheidslimiet } from './snelheidslimiet.js';

const MINUUT = 60_000;

function configuratie(werkplekUrl = 'http://localhost:5173', extra: Record<string, string> = {}) {
  return leesConfiguratie({
    ...extra,
    GEMEENTEN: 'vlietdorp,heuvelstad',
    KEYCLOAK_URL: 'http://127.0.0.1:8080',
    API_URL: 'http://127.0.0.1:3000',
    WERKPLEK_URL: werkplekUrl,
    WERKPLEK_CLIENT_SECRET_VLIETDORP: 'geheim-v',
    WERKPLEK_CLIENT_SECRET_HEUVELSTAD: 'geheim-h',
    PORTAAL_URL: 'http://localhost:5174',
    PORTAAL_CLIENT_SECRET_VLIETDORP: 'geheim-pv',
    PORTAAL_CLIENT_SECRET_HEUVELSTAD: 'geheim-ph',
  });
}

class NepAanbieder implements Identiteitsaanbieder {
  readonly wissels: { gemeente: string; callback: string; inlog: Inlog }[] = [];
  readonly verversingen: string[] = [];
  nieuweInlogs = 0;
  wisselFaalt = false;
  verversFaalt = false;
  constructor(private readonly nu: () => number) {}

  async nieuweInlog(gemeente: string): Promise<{ url: URL; inlog: Inlog }> {
    this.nieuweInlogs += 1;
    return {
      url: new URL(`http://127.0.0.1:8080/realms/${gemeente}/auth?state=s-${gemeente}`),
      inlog: { gemeente, state: `s-${gemeente}`, nonce: 'n', codeVerifier: 'v' },
    };
  }
  async wisselCode(gemeente: string, callback: URL, inlog: Inlog): Promise<Tokens> {
    this.wissels.push({ gemeente, callback: callback.href, inlog });
    if (this.wisselFaalt) throw new Error('ongeldige code');
    return { accessToken: 'toegang-1', verlooptOp: this.nu() + 5 * MINUUT, refreshToken: 'ververs-1', idToken: 'id-1' };
  }
  async ververs(_gemeente: string, refreshToken: string): Promise<Tokens> {
    this.verversingen.push(refreshToken);
    if (this.verversFaalt) throw new Error('verlopen');
    return { accessToken: 'toegang-2', verlooptOp: this.nu() + 5 * MINUUT, refreshToken: 'ververs-2', idToken: 'id-1' };
  }
  async uitlogUrl(gemeente: string, idToken: string | undefined): Promise<URL> {
    return new URL(`http://127.0.0.1:8080/realms/${gemeente}/logout?hint=${idToken ?? ''}`);
  }
}

class NepApi implements Api {
  readonly tokens: string[] = [];
  rollen: string[] = ['consulent'];
  status = 200;
  async ik(accessToken: string) {
    this.tokens.push(accessToken);
    if (this.status !== 200) return { status: this.status };
    return { status: 200, lichaam: { id: 'u-fatima', gemeente: 'vlietdorp', rollen: this.rollen } };
  }
}

let app: INestApplication | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function opzet(
  werkplekUrl?: string,
  grenzen: {
    perMinuut?: number;
    maximaalOpenInlogs?: number;
    vertrouwdeProxyHops?: string;
    app?: 'werkplek' | 'portaal';
    rollen?: string[];
  } = {},
) {
  let nu = 1_000_000;
  const klok = () => nu;
  const aanbieder = new NepAanbieder(klok);
  const api = new NepApi();
  if (grenzen.rollen) api.rollen = grenzen.rollen;
  const opslag = new InMemorySessieOpslag(
    klok,
    {
      inactiefMs: 30 * MINUUT,
      maximaalMs: 8 * 60 * MINUUT,
      inlogMs: 10 * MINUUT,
    },
    grenzen.maximaalOpenInlogs,
  );
  const inloglimiet = new Snelheidslimiet(klok, grenzen.perMinuut ?? 100, MINUUT);
  const instellingen = configuratie(werkplekUrl, {
    ...(grenzen.vertrouwdeProxyHops === undefined ? {} : { VERTROUWDE_PROXY_HOPS: grenzen.vertrouwdeProxyHops }),
    ...(grenzen.app === undefined ? {} : { BFF_APP: grenzen.app }),
  });
  const module = await Test.createTestingModule({
    imports: [AuthModule.met(instellingen, { aanbieder, api, opslag, klok, inloglimiet })],
  }).compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app, instellingen);
  await app.listen(0, '127.0.0.1');
  const basis = await app.getUrl();
  const vraag = (pad: string, init: RequestInit = {}) => fetch(`${basis}${pad}`, { redirect: 'manual', ...init });
  return { aanbieder, api, vraag, verstrijk: (ms: number) => void (nu += ms) };
}

const cookie = (antwoord: Response, naam: string): string | undefined =>
  antwoord.headers.getSetCookie().find((c) => c.startsWith(`${naam}=`));
const waarde = (setCookie: string | undefined): string => setCookie?.split(';')[0] ?? '';

async function logIn(vraag: (pad: string, init?: RequestInit) => Promise<Response>, app = 'werkplek') {
  const start = await vraag('/auth/inloggen/vlietdorp');
  const inlog = waarde(cookie(start, `${app}_inlog`));
  const terug = await vraag('/auth/terug?code=c&state=s-vlietdorp&iss=x', { headers: { cookie: inlog } });
  return { start, inlog, terug, sessie: waarde(cookie(terug, `${app}_sessie`)) };
}

describe('inloggen via de BFF (ADR-0018)', () => {
  it('GET /auth/inloggen/:gemeente stuurt door naar de realm, met een inlogcookie Lax op /auth/terug', async () => {
    const { vraag } = await opzet();
    const antwoord = await vraag('/auth/inloggen/heuvelstad');

    expect(antwoord.status).toBe(302);
    expect(antwoord.headers.get('location')).toBe('http://127.0.0.1:8080/realms/heuvelstad/auth?state=s-heuvelstad');
    const inlog = cookie(antwoord, 'werkplek_inlog') ?? '';
    expect(inlog).toMatch(/; Path=\/auth\/terug; Max-Age=600; HttpOnly; SameSite=Lax$/);
  });

  it('een gemeente die niet in GEMEENTEN staat: 404, zonder cookie', async () => {
    const { vraag } = await opzet();
    const antwoord = await vraag('/auth/inloggen/elders');

    expect(antwoord.status).toBe(404);
    expect(antwoord.headers.getSetCookie()).toEqual([]);
  });

  it('GET /auth/terug wisselt de code met de redirect-URI van de werkplek en zet een sessiecookie Strict', async () => {
    const { vraag, aanbieder } = await opzet();
    const { terug } = await logIn(vraag);

    expect(terug.status).toBe(302);
    expect(terug.headers.get('location')).toBe('http://localhost:5173/');
    expect(aanbieder.wissels).toEqual([
      {
        gemeente: 'vlietdorp',
        callback: 'http://localhost:5173/auth/terug?code=c&state=s-vlietdorp&iss=x',
        inlog: { gemeente: 'vlietdorp', state: 's-vlietdorp', nonce: 'n', codeVerifier: 'v' },
      },
    ]);
    expect(cookie(terug, 'werkplek_sessie')).toMatch(
      /^werkplek_sessie=[\w-]{43}; Path=\/; Max-Age=28800; HttpOnly; SameSite=Strict$/,
    );
    expect(cookie(terug, 'werkplek_inlog')).toMatch(/^werkplek_inlog=; Path=\/auth\/terug; Max-Age=0/);
  });

  it('het sessie-ID is niet het inlog-ID (geen session fixation)', async () => {
    const { vraag } = await opzet();
    const { inlog, sessie } = await logIn(vraag);

    expect(sessie.split('=')[1]).not.toBe(inlog.split('=')[1]);
  });

  it('GET /auth/terug zonder inlogcookie: 400, geen sessie', async () => {
    const { vraag, aanbieder } = await opzet();
    const antwoord = await vraag('/auth/terug?code=c&state=s-vlietdorp');

    expect(antwoord.status).toBe(400);
    expect(cookie(antwoord, 'werkplek_sessie')).toBeUndefined();
    expect(aanbieder.wissels).toEqual([]);
  });

  it('een inlogcookie werkt maar één keer', async () => {
    const { vraag } = await opzet();
    const { inlog } = await logIn(vraag);
    const nogmaals = await vraag('/auth/terug?code=c&state=s-vlietdorp', { headers: { cookie: inlog } });

    expect(nogmaals.status).toBe(400);
  });

  it('weigert de aanbieder de code, dan 400 en geen sessie', async () => {
    const { vraag, aanbieder } = await opzet();
    aanbieder.wisselFaalt = true;
    const { terug } = await logIn(vraag);

    expect(terug.status).toBe(400);
    expect(cookie(terug, 'werkplek_sessie')).toBeUndefined();
  });

  it('breekt de gebruiker het inloggen af, dan terug naar de werkplek met een melding', async () => {
    const { vraag, aanbieder } = await opzet();
    const start = await vraag('/auth/inloggen/vlietdorp');
    const antwoord = await vraag('/auth/terug?error=access_denied&state=s-vlietdorp', {
      headers: { cookie: waarde(cookie(start, 'werkplek_inlog')) },
    });

    expect(antwoord.status).toBe(302);
    expect(antwoord.headers.get('location')).toBe('http://localhost:5173/?inloggen=mislukt');
    expect(aanbieder.wissels).toEqual([]);
  });

  it('Secure op beide cookies als de werkplek op https staat', async () => {
    const { vraag } = await opzet('https://werkplek.example');
    const { start, terug } = await logIn(vraag);

    expect(cookie(start, 'werkplek_inlog')).toMatch(/; Secure$/);
    expect(cookie(terug, 'werkplek_sessie')).toMatch(/; Secure$/);
  });
});

describe('grenzen aan inlogpogingen (dreigingsmodel M4)', () => {
  it('boven de limiet per IP-adres: 429 met Retry-After, geen cookie en geen nieuwe poging bij de realm', async () => {
    const { vraag, aanbieder } = await opzet(undefined, { perMinuut: 2 });
    await vraag('/auth/inloggen/vlietdorp');
    await vraag('/auth/inloggen/vlietdorp');

    const derde = await vraag('/auth/inloggen/vlietdorp');

    expect(derde.status).toBe(429);
    expect(Number(derde.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(cookie(derde, 'werkplek_inlog')).toBeUndefined();
    expect(aanbieder.nieuweInlogs).toBe(2);
  });

  it('na een minuut mag het weer', async () => {
    const { vraag, verstrijk } = await opzet(undefined, { perMinuut: 1 });
    await vraag('/auth/inloggen/vlietdorp');
    expect((await vraag('/auth/inloggen/vlietdorp')).status).toBe(429);

    verstrijk(MINUUT);

    expect((await vraag('/auth/inloggen/vlietdorp')).status).toBe(302);
  });

  it('staan er al te veel pogingen open: 503 en geen cookie', async () => {
    const { vraag } = await opzet(undefined, { maximaalOpenInlogs: 1 });
    await vraag('/auth/inloggen/vlietdorp');

    const tweede = await vraag('/auth/inloggen/heuvelstad');

    expect(tweede.status).toBe(503);
    expect(cookie(tweede, 'werkplek_inlog')).toBeUndefined();
  });

  it('een afgeronde inlog maakt weer ruimte', async () => {
    const { vraag } = await opzet(undefined, { maximaalOpenInlogs: 1 });
    await logIn(vraag);

    expect((await vraag('/auth/inloggen/vlietdorp')).status).toBe(302);
  });

  // Achter nginx (de werkplek) komt elk verzoek van hetzelfde adres; het adres van de afzender
  // staat dan achteraan in X-Forwarded-For. Alleen wat de vertrouwde proxy zelf toevoegt telt.
  const inloggenVanaf = (vraag: (pad: string, init?: RequestInit) => Promise<Response>, doorgestuurd?: string) =>
    vraag('/auth/inloggen/vlietdorp', doorgestuurd ? { headers: { 'x-forwarded-for': doorgestuurd } } : {});

  it('zonder vertrouwde proxy telt X-Forwarded-For niet: een vervalst adres geeft geen eigen teller', async () => {
    const { vraag } = await opzet(undefined, { perMinuut: 1 });
    await inloggenVanaf(vraag, '198.51.100.1');

    expect((await inloggenVanaf(vraag, '198.51.100.2')).status).toBe(429);
  });

  it('met één vertrouwde proxy heeft elk adres dat de proxy doorgeeft een eigen teller', async () => {
    const { vraag } = await opzet(undefined, { perMinuut: 1, vertrouwdeProxyHops: '1' });
    await inloggenVanaf(vraag, '198.51.100.1');

    expect((await inloggenVanaf(vraag, '198.51.100.1')).status).toBe(429);
    expect((await inloggenVanaf(vraag, '198.51.100.2')).status).toBe(302);
  });

  it('met één vertrouwde proxy telt alleen het laatste adres: wat de afzender ervoor zet, telt niet', async () => {
    const { vraag } = await opzet(undefined, { perMinuut: 1, vertrouwdeProxyHops: '1' });
    await inloggenVanaf(vraag, '203.0.113.1, 198.51.100.1');

    expect((await inloggenVanaf(vraag, '203.0.113.2, 198.51.100.1')).status).toBe(429);
  });

  it('met een vertrouwde proxy maar zonder X-Forwarded-For telt het adres van de verbinding', async () => {
    const { vraag } = await opzet(undefined, { perMinuut: 1, vertrouwdeProxyHops: '1' });
    await inloggenVanaf(vraag);

    expect((await inloggenVanaf(vraag)).status).toBe(429);
    expect((await inloggenVanaf(vraag, '198.51.100.1')).status).toBe(302);
  });
});

describe('GET /auth/ik', () => {
  it('met een sessie: gemeente en rollen volgens de API, opgevraagd met het access-token', async () => {
    const { vraag, api } = await opzet();
    const { sessie } = await logIn(vraag);
    const antwoord = await vraag('/auth/ik', { headers: { cookie: sessie } });

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ gemeente: 'vlietdorp', rollen: ['consulent'] });
    // Eén keer bij het inloggen (de rolcontrole, ADR-0026) en één keer voor /auth/ik.
    expect(api.tokens).toEqual(['toegang-1', 'toegang-1']);
  });

  it('geeft geen token of sessie-ID terug aan de browser', async () => {
    const { vraag } = await opzet();
    const { sessie } = await logIn(vraag);
    const tekst = await (await vraag('/auth/ik', { headers: { cookie: sessie } })).text();

    expect(tekst).not.toMatch(/toegang|ververs|id-1/);
    expect(tekst).not.toContain(sessie.split('=')[1]);
  });

  it('zonder of met een onbekende sessie: 401', async () => {
    const { vraag } = await opzet();

    expect((await vraag('/auth/ik')).status).toBe(401);
    expect((await vraag('/auth/ik', { headers: { cookie: 'werkplek_sessie=onbekend' } })).status).toBe(401);
  });

  it('een bijna verlopen access-token wordt eerst ververst', async () => {
    const { vraag, api, aanbieder, verstrijk } = await opzet();
    const { sessie } = await logIn(vraag);
    verstrijk(5 * MINUUT - 10_000);

    expect((await vraag('/auth/ik', { headers: { cookie: sessie } })).status).toBe(200);
    expect(aanbieder.verversingen).toEqual(['ververs-1']);
    expect(api.tokens).toEqual(['toegang-1', 'toegang-2']);
  });

  it('lukt verversen niet, dan 401 en is de sessie weg', async () => {
    const { vraag, aanbieder, verstrijk } = await opzet();
    const { sessie } = await logIn(vraag);
    aanbieder.verversFaalt = true;
    verstrijk(6 * MINUUT);

    expect((await vraag('/auth/ik', { headers: { cookie: sessie } })).status).toBe(401);
    aanbieder.verversFaalt = false;
    expect((await vraag('/auth/ik', { headers: { cookie: sessie } })).status).toBe(401);
  });
});

describe('POST /auth/uitloggen', () => {
  it('zonder de CSRF-header: 403, en de sessie blijft', async () => {
    const { vraag } = await opzet();
    const { sessie } = await logIn(vraag);
    const antwoord = await vraag('/auth/uitloggen', { method: 'POST', headers: { cookie: sessie } });

    expect(antwoord.status).toBe(403);
    expect((await vraag('/auth/ik', { headers: { cookie: sessie } })).status).toBe(200);
  });

  it('met de CSRF-header: sessie weg, cookie gewist, uitlog-URL van de realm', async () => {
    const { vraag } = await opzet();
    const { sessie } = await logIn(vraag);
    const antwoord = await vraag('/auth/uitloggen', { method: 'POST', headers: { cookie: sessie, 'x-werkplek': '1' } });

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ uitlogUrl: 'http://127.0.0.1:8080/realms/vlietdorp/logout?hint=id-1' });
    expect(cookie(antwoord, 'werkplek_sessie')).toMatch(/^werkplek_sessie=; Path=\/; Max-Age=0/);
    expect((await vraag('/auth/ik', { headers: { cookie: sessie } })).status).toBe(401);
  });

  it('zonder sessie: terug naar de werkplek', async () => {
    const { vraag } = await opzet();
    const antwoord = await vraag('/auth/uitloggen', { method: 'POST', headers: { 'x-werkplek': '1' } });

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ uitlogUrl: 'http://localhost:5173/' });
  });
});

describe('de rol past bij de app (ADR-0026)', () => {
  it('het portaal: een inwoner krijgt een sessie met eigen cookienamen, op de origin van het portaal', async () => {
    const { vraag, aanbieder } = await opzet(undefined, { app: 'portaal', rollen: ['inwoner'] });
    const { start, terug, sessie } = await logIn(vraag, 'portaal');

    expect(cookie(start, 'portaal_inlog')).toMatch(/; Path=\/auth\/terug; Max-Age=600; HttpOnly; SameSite=Lax$/);
    expect(cookie(start, 'werkplek_inlog')).toBeUndefined();
    expect(aanbieder.wissels[0]?.callback).toMatch(/^http:\/\/localhost:5174\/auth\/terug\?/);
    expect(terug.headers.get('location')).toBe('http://localhost:5174/');
    expect(sessie).toMatch(/^portaal_sessie=[\w-]{43}$/);
    expect((await vraag('/auth/ik', { headers: { cookie: sessie } })).status).toBe(200);
  });

  it.each([
    ['portaal', ['consulent'], 'http://localhost:5174'],
    ['portaal', ['teamleider'], 'http://localhost:5174'],
    ['portaal', [], 'http://localhost:5174'],
    ['werkplek', ['inwoner'], 'http://localhost:5173'],
  ] as const)('%s met de rollen %j: geen sessie, terug met een melding', async (app, rollen, origin) => {
    const { vraag } = await opzet(undefined, { app, rollen: [...rollen] });
    const { terug, sessie } = await logIn(vraag, app);

    expect(terug.status).toBe(302);
    expect(terug.headers.get('location')).toBe(`${origin}/?inloggen=geweigerd`);
    expect(sessie).toBe('');
    expect(terug.headers.getSetCookie().some((c) => /_sessie=[^;]/.test(c))).toBe(false);
  });

  it('kan de API de rollen niet geven, dan geen sessie', async () => {
    const { vraag, api } = await opzet();
    api.status = 503;
    const { terug, sessie } = await logIn(vraag);

    expect(terug.headers.get('location')).toBe('http://localhost:5173/?inloggen=geweigerd');
    expect(sessie).toBe('');
  });
});

describe('het doel na het inloggen (ADR-0018, aanvulling 2026-12-05 en 2026-12-25; KG12)', () => {
  /** Inloggen met een `?bericht=...` of `?scherm=...&zaak=...` (al gecodeerd) en terug van de realm; geeft de doorverwijzing na `/auth/terug`. */
  async function naarNaInloggen(
    vraag: (pad: string, init?: RequestInit) => Promise<Response>,
    app: 'werkplek' | 'portaal',
    zoek: string,
  ): Promise<string | null> {
    const start = await vraag(`/auth/inloggen/vlietdorp${zoek}`);
    expect(start.status).toBe(302);
    const inlog = waarde(cookie(start, `${app}_inlog`));
    const terug = await vraag('/auth/terug?code=c&state=s-vlietdorp&iss=x', { headers: { cookie: inlog } });
    return terug.headers.get('location');
  }

  it('het portaal: na het inloggen naar het bericht, op de origin van het portaal', async () => {
    const { vraag } = await opzet(undefined, { app: 'portaal', rollen: ['inwoner'] });
    expect(await naarNaInloggen(vraag, 'portaal', '?bericht=B-2f9c0d3e-1a2b')).toBe(
      'http://localhost:5174/berichten/B-2f9c0d3e-1a2b',
    );
  });

  it.each([
    ['een adres', `?bericht=${encodeURIComponent('https://elders.example')}`],
    ['een adres zonder schema', `?bericht=${encodeURIComponent('//elders.example')}`],
    ['een backslash', `?bericht=${encodeURIComponent('/\\elders.example')}`],
    ['een pad omhoog', `?bericht=${encodeURIComponent('../auth/uitloggen')}`],
    ['een regeleinde', `?bericht=${encodeURIComponent('B-1\r\nX: y')}`],
    ['twee waarden', '?bericht=B-1&bericht=B-2'],
    ['een object', '?bericht[x]=B-1'],
  ])('het portaal met %s: gewoon inloggen, naar de app zelf', async (_soort, zoek) => {
    const { vraag } = await opzet(undefined, { app: 'portaal', rollen: ['inwoner'] });
    expect(await naarNaInloggen(vraag, 'portaal', zoek)).toBe('http://localhost:5174/');
  });

  it('de werkplek negeert het bericht', async () => {
    const { vraag } = await opzet();
    expect(await naarNaInloggen(vraag, 'werkplek', '?bericht=B-1')).toBe('http://localhost:5173/');
  });

  it('de werkplek: na het inloggen terug naar dezelfde zaak, op de origin van de werkplek (AUD-064)', async () => {
    const { vraag } = await opzet();
    expect(await naarNaInloggen(vraag, 'werkplek', '?scherm=verslag&zaak=M-2f9c0d3e-1a2b')).toBe(
      'http://localhost:5173/meldingen/M-2f9c0d3e-1a2b/verslag',
    );
  });

  it.each([
    ['een adres als scherm', `?scherm=${encodeURIComponent('https://elders.example')}&zaak=M-1`],
    ['een adres als nummer', `?scherm=verslag&zaak=${encodeURIComponent('//elders.example')}`],
    ['een regeleinde', `?scherm=verslag&zaak=${encodeURIComponent('M-1\r\nX: y')}`],
    ['twee nummers', '?scherm=verslag&zaak=M-1&zaak=M-2'],
    ['alleen een nummer', '?zaak=M-1'],
  ])('de werkplek met %s: gewoon inloggen, naar de app zelf', async (_soort, zoek) => {
    const { vraag } = await opzet();
    expect(await naarNaInloggen(vraag, 'werkplek', zoek)).toBe('http://localhost:5173/');
  });

  it('een geweigerde inlog gaat niet naar het bericht, maar terug met de melding', async () => {
    const { vraag } = await opzet(undefined, { app: 'portaal', rollen: ['consulent'] });
    expect(await naarNaInloggen(vraag, 'portaal', '?bericht=B-1')).toBe('http://localhost:5174/?inloggen=geweigerd');
  });

  it('het bericht staat niet in de inlogcookie of in de doorverwijzing naar de realm', async () => {
    const { vraag } = await opzet(undefined, { app: 'portaal', rollen: ['inwoner'] });
    const start = await vraag('/auth/inloggen/vlietdorp?bericht=B-geheim-1');
    expect(start.headers.get('location')).not.toContain('B-geheim-1');
    expect(start.headers.getSetCookie().join('\n')).not.toContain('B-geheim-1');
  });

  it('het nummer van de zaak staat niet in de inlogcookie of in de doorverwijzing naar de realm', async () => {
    const { vraag } = await opzet();
    const start = await vraag('/auth/inloggen/vlietdorp?scherm=verslag&zaak=M-geheim-1');
    expect(start.headers.get('location')).not.toContain('M-geheim-1');
    expect(start.headers.getSetCookie().join('\n')).not.toContain('M-geheim-1');
  });
});
