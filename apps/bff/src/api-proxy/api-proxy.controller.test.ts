import 'reflect-metadata';
import { createServer, type IncomingHttpHeaders, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pasInstellingenToe } from '../app-instellingen.js';
import { leesConfiguratie } from '../configuratie.js';
import { GROTE_JSON_LIMIET } from '../grote-json.js';
import { AppModule } from '../app.module.js';
import type { App } from '../app-soort.js';
import type { Api, Identiteitsaanbieder, Inlog, Tokens } from '../auth/poorten.js';
import { GROTE_TIMEOUT_MS, TIMEOUT_MS, timeoutVoor } from './api-proxy.controller.js';

const MINUUT = 60_000;

interface Ontvangen {
  methode: string;
  pad: string;
  headers: IncomingHttpHeaders;
  lichaam: string;
}

/** Een echte HTTP-server als nep-API: laat zien wat er werkelijk aankomt. */
async function nepApi(
  antwoord: (o: Ontvangen) => { status: number; lichaam?: unknown; headers?: Record<string, string> },
) {
  const ontvangen: Ontvangen[] = [];
  const server: Server = createServer((verzoek, res) => {
    // Eerst de bytes, dan de tekst: een teken van meer bytes kan over twee stukken vallen.
    const delen: Buffer[] = [];
    verzoek.on('data', (deel: Buffer) => delen.push(deel));
    verzoek.on('end', () => {
      const lichaam = Buffer.concat(delen).toString('utf8');
      const o = { methode: verzoek.method ?? '', pad: verzoek.url ?? '', headers: verzoek.headers, lichaam };
      ontvangen.push(o);
      const { status, lichaam: uit, headers } = antwoord(o);
      res.writeHead(status, { 'content-type': 'application/json', ...headers });
      res.end(uit === undefined ? '' : JSON.stringify(uit));
    });
  });
  await new Promise<void>((klaar) => server.listen(0, '127.0.0.1', klaar));
  return { server, ontvangen, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

/**
 * Een POST die alleen de headers stuurt: content-length belooft een grote body, maar die komt nooit. Een
 * antwoord kan dus alleen komen van een BFF die de body niet leest. Anders na `wachtMs`: geen antwoord.
 */
function zonderBody(
  basis: string,
  pad: string,
  headers: Record<string, string>,
  { methode = 'POST', lengte = GROTE_JSON_LIMIET - 1, wachtMs = 2_000 } = {},
): Promise<{ status: number; lichaam: unknown } | 'geen antwoord'> {
  return new Promise((klaar) => {
    const verzoek = request(new URL(pad, basis), {
      method: methode,
      headers: { ...headers, 'content-type': 'application/json', 'content-length': String(lengte) },
    });
    const wekker = setTimeout(() => {
      verzoek.destroy();
      klaar('geen antwoord');
    }, wachtMs);
    verzoek.on('error', () => undefined);
    verzoek.on('response', (antwoord) => {
      let lichaam = '';
      antwoord.on('data', (deel: Buffer) => (lichaam += deel.toString()));
      antwoord.on('end', () => {
        clearTimeout(wekker);
        verzoek.destroy();
        klaar({ status: antwoord.statusCode ?? 0, lichaam: JSON.parse(lichaam) as unknown });
      });
    });
    verzoek.flushHeaders();
  });
}

class NepAanbieder implements Identiteitsaanbieder {
  readonly verversingen: string[] = [];
  constructor(private readonly nu: () => number) {}
  async nieuweInlog(gemeente: string): Promise<{ url: URL; inlog: Inlog }> {
    return {
      url: new URL('http://127.0.0.1:8080/auth'),
      inlog: { gemeente, state: 's', nonce: 'n', codeVerifier: 'v' },
    };
  }
  async wisselCode(): Promise<Tokens> {
    return { accessToken: 'toegang-1', verlooptOp: this.nu() + 5 * MINUUT, refreshToken: 'ververs-1', idToken: 'id-1' };
  }
  async ververs(_gemeente: string, refreshToken: string): Promise<Tokens> {
    this.verversingen.push(refreshToken);
    return { accessToken: 'toegang-2', verlooptOp: this.nu() + 5 * MINUUT, refreshToken: 'ververs-2' };
  }
  async uitlogUrl(): Promise<URL> {
    return new URL('http://127.0.0.1:8080/logout');
  }
}

// Na het inloggen toetst de BFF de rol bij de API (ADR-0026); hier een vaste uitkomst per app.
const ikAls = (rollen: string[]): Api => ({
  ik: async () => ({ status: 200, lichaam: { id: 'u-1', gemeente: 'vlietdorp', rollen } }),
});

let app: INestApplication | undefined;
let api: Server | undefined;
afterEach(async () => {
  vi.restoreAllMocks();
  await app?.close();
  api?.close();
  app = undefined;
  api = undefined;
});

async function opzet(
  antwoord: Parameters<typeof nepApi>[0] = () => ({ status: 200, lichaam: { ok: true } }),
  soort: App = 'werkplek',
) {
  const nep = await nepApi(antwoord);
  api = nep.server;
  let nu = 1_000_000;
  const klok = () => nu;
  const aanbieder = new NepAanbieder(klok);
  const configuratie = leesConfiguratie({
    BFF_APP: soort,
    GEMEENTEN: 'vlietdorp',
    KEYCLOAK_URL: 'http://127.0.0.1:8080',
    API_URL: nep.url,
    WERKPLEK_URL: 'http://localhost:5173',
    WERKPLEK_CLIENT_SECRET_VLIETDORP: 'geheim',
    PORTAAL_URL: 'http://localhost:5174',
    PORTAAL_CLIENT_SECRET_VLIETDORP: 'geheim-p',
  });
  // Geen eigen opslag: de standaardopslag uit de AppModule moet voor auth en proxy dezelfde zijn.
  const vervangingen = { aanbieder, api: ikAls(soort === 'portaal' ? ['inwoner'] : ['consulent']), klok };
  const module = await Test.createTestingModule({
    // Via de AppModule: zo test dit ook dat auth en proxy dezelfde sessieopslag delen.
    imports: [AppModule.met(configuratie, vervangingen)],
  }).compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app, configuratie);
  await app.listen(0, '127.0.0.1');
  const basis = await app.getUrl();
  const vraag = (pad: string, init: RequestInit = {}) => fetch(`${basis}${pad}`, { redirect: 'manual', ...init });

  // Inloggen met de nep-aanbieder.
  const start = await vraag('/auth/inloggen/vlietdorp');
  const inlog = start.headers.getSetCookie()[0]?.split(';')[0] ?? '';
  const terug = await vraag('/auth/terug?code=c&state=s', { headers: { cookie: inlog } });
  const sessie =
    terug.headers
      .getSetCookie()
      .find((c) => c.startsWith(`${soort}_sessie=`))
      ?.split(';')[0] ?? '';

  return { basis, vraag, sessie, ontvangen: nep.ontvangen, aanbieder, verstrijk: (ms: number) => void (nu += ms) };
}

describe('/api/* naar de API (ADR-0018)', () => {
  it('GET zet pad en query door, met het bearer-token uit de sessie', async () => {
    const { vraag, sessie, ontvangen } = await opzet(() => ({ status: 200, lichaam: { meldingen: [] } }));
    const antwoord = await vraag('/api/werkvoorraad?peildatum=2026-11-16', { headers: { cookie: sessie } });

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ meldingen: [] });
    expect(ontvangen).toHaveLength(1);
    expect(ontvangen[0]).toMatchObject({ methode: 'GET', pad: '/werkvoorraad?peildatum=2026-11-16' });
    expect(ontvangen[0]?.headers['authorization']).toBe('Bearer toegang-1');
  });

  it('stuurt geen cookie, CSRF-header of eigen Authorization van de browser door', async () => {
    const { vraag, sessie, ontvangen } = await opzet();
    await vraag('/api/ik', {
      headers: { cookie: `${sessie}; ander=x`, authorization: 'Bearer van-de-browser', 'x-werkplek': '1' },
    });

    const headers = ontvangen[0]?.headers ?? {};
    expect(headers['cookie']).toBeUndefined();
    expect(headers['x-werkplek']).toBeUndefined();
    expect(headers['authorization']).toBe('Bearer toegang-1');
  });

  it('zonder sessie: 401, en de API wordt niet aangeroepen', async () => {
    const { vraag, ontvangen } = await opzet();

    expect((await vraag('/api/werkvoorraad')).status).toBe(401);
    expect(ontvangen).toEqual([]);
  });

  it('POST zonder de CSRF-header: 403, en de API wordt niet aangeroepen', async () => {
    const { vraag, sessie, ontvangen } = await opzet();

    expect((await vraag('/api/meldingen/M-1/oppakken', { method: 'POST', headers: { cookie: sessie } })).status).toBe(
      403,
    );
    expect(ontvangen).toEqual([]);
  });

  it('POST met de CSRF-header: doorgezet, ook met een JSON-lichaam', async () => {
    const { vraag, sessie, ontvangen } = await opzet(() => ({
      status: 200,
      lichaam: { id: 'M-1', status: 'in behandeling' },
    }));
    const antwoord = await vraag('/api/meldingen/M-1/oppakken', {
      method: 'POST',
      headers: { cookie: sessie, 'x-werkplek': '1', 'content-type': 'application/json' },
      body: JSON.stringify({ reden: 'x' }),
    });

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ id: 'M-1', status: 'in behandeling' });
    expect(ontvangen[0]).toMatchObject({ methode: 'POST', pad: '/meldingen/M-1/oppakken', lichaam: '{"reden":"x"}' });
  });

  it('statuscodes van de API komen ongewijzigd terug (404, 409)', async () => {
    const { vraag, sessie } = await opzet((o) =>
      o.pad.startsWith('/meldingen/M-5') ? { status: 409, lichaam: { message: 'afgerond' } } : { status: 404 },
    );

    expect((await vraag('/api/meldingen/onbekend', { headers: { cookie: sessie } })).status).toBe(404);
    const conflict = await vraag('/api/meldingen/M-5/oppakken', {
      method: 'POST',
      headers: { cookie: sessie, 'x-werkplek': '1' },
    });
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toEqual({ message: 'afgerond' });
  });

  it('een 422 komt met de body ongewijzigd terug, ook met reden en leeg (ADR-0028, aanvulling 2026-11-14)', async () => {
    const weigering = {
      message: 'Ongeldige invoer: onderwerp d, g leeg',
      error: 'Unprocessable Entity',
      statusCode: 422,
      reden: 'leeg onderwerp',
      leeg: ['d', 'g'],
    };
    const { vraag, sessie } = await opzet(() => ({ status: 422, lichaam: weigering }));

    const antwoord = await vraag('/api/meldingen/M-1/verslag/verstrekken', {
      method: 'POST',
      headers: { cookie: sessie, 'x-werkplek': '1' },
    });

    expect(antwoord.status).toBe(422);
    expect(await antwoord.json()).toEqual(weigering);
  });

  it('503 met Retry-After van de API komt ongewijzigd terug, in werkplek en portaal (ADR-0033, aanvulling 2026-11-14)', async () => {
    const bezet = () => ({
      status: 503,
      lichaam: { statusCode: 503, message: 'Even bezet, probeer het zo opnieuw' },
      headers: { 'retry-after': '2' },
    });
    const werkplek = await opzet(bezet);
    const viaWerkplek = await werkplek.vraag('/api/meldingen/M-1/verslag/verstrekken', {
      method: 'POST',
      headers: { cookie: werkplek.sessie, 'x-werkplek': '1' },
    });
    expect(viaWerkplek.status).toBe(503);
    expect(viaWerkplek.headers.get('retry-after')).toBe('2');
    expect(await viaWerkplek.json()).toEqual({ statusCode: 503, message: 'Even bezet, probeer het zo opnieuw' });
    // Eén verzoek naar de API: de BFF probeert het niet zelf opnieuw.
    expect(werkplek.ontvangen).toHaveLength(1);

    await app?.close();
    api?.close();
    const portaal = await opzet(bezet, 'portaal');
    const viaPortaal = await portaal.vraag('/api/portaal/meldingen/M-1/verslag/reactie', {
      method: 'POST',
      headers: { cookie: portaal.sessie, 'x-werkplek': '1' },
    });
    expect(viaPortaal.status).toBe(503);
    expect(viaPortaal.headers.get('retry-after')).toBe('2');
    expect(portaal.ontvangen).toHaveLength(1);
  });

  it('geeft geen Set-Cookie of andere headers van de API door, alleen het content-type', async () => {
    const { vraag, sessie } = await opzet(() => ({
      status: 200,
      lichaam: {},
      headers: { 'set-cookie': 'api=1', 'x-intern': 'geheim' },
    }));
    const antwoord = await vraag('/api/ik', { headers: { cookie: sessie } });

    expect(antwoord.headers.getSetCookie()).toEqual([]);
    expect(antwoord.headers.get('x-intern')).toBeNull();
    expect(antwoord.headers.get('content-type')).toContain('application/json');
  });

  it('bij een document: content-disposition, nosniff, CSP en cache-control van de API mee naar de browser (ADR-0030, DOC5)', async () => {
    const { vraag, sessie } = await opzet(() => ({
      status: 200,
      lichaam: {},
      headers: {
        'content-disposition': 'attachment; filename="document-DOC-1.pdf"',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "sandbox; default-src 'none'",
        'cache-control': 'no-store',
      },
    }));
    const antwoord = await vraag('/api/meldingen/M-1/documenten/DOC-1', { headers: { cookie: sessie } });

    expect(antwoord.headers.get('content-disposition')).toBe('attachment; filename="document-DOC-1.pdf"');
    expect(antwoord.headers.get('x-content-type-options')).toBe('nosniff');
    expect(antwoord.headers.get('content-security-policy')).toBe("sandbox; default-src 'none'");
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
  });

  it('een grote body alleen bij een document toevoegen: 1 MB naar die route door, 200 kB elders 413 (ADR-0030)', async () => {
    const { vraag, sessie, ontvangen } = await opzet(() => ({ status: 201, lichaam: { id: 'DOC-1' } }));
    const kop = { cookie: sessie, 'x-werkplek': '1', 'content-type': 'application/json' };
    const groot = JSON.stringify({ soort: 'offerte', inhoud: 'A'.repeat(1024 * 1024) });

    const document = await vraag('/api/meldingen/M-1/documenten', { method: 'POST', headers: kop, body: groot });
    const elders = await vraag('/api/meldingen/M-1/oppakken', {
      method: 'POST',
      headers: kop,
      body: JSON.stringify({ x: 'y'.repeat(200 * 1024) }),
    });

    expect([document.status, elders.status]).toEqual([201, 413]);
    expect(ontvangen.map((o) => [o.pad, o.lichaam.length])).toEqual([['/meldingen/M-1/documenten', groot.length]]);
  });

  it('ingelogd en met de CSRF-header: een body van bijna 7 MB naar de grote route gaat door (ADR-0030)', async () => {
    const { vraag, sessie, ontvangen } = await opzet(() => ({ status: 201, lichaam: { id: 'DOC-1' } }));
    const groot = JSON.stringify({ inhoud: 'A'.repeat(GROTE_JSON_LIMIET - 20) });
    const antwoord = await vraag('/api/meldingen/M-1/documenten', {
      method: 'POST',
      headers: { cookie: sessie, 'x-werkplek': '1', 'content-type': 'application/json' },
      body: groot,
    });

    expect(antwoord.status).toBe(201);
    expect(ontvangen.map((o) => o.lichaam.length)).toEqual([groot.length]);
  });

  // Sessie en CSRF vóór de grote body (DOC4): wie niet mag, laat de BFF geen 7 MB lezen. Dezelfde weigering
  // als op een gewone route.
  it.each([
    ['werkplek', '/api/meldingen/M-1/documenten'],
    ['werkplek', '/api/jeugd/aanvragen/JA-1/documenten'],
    ['werkplek', '/api/inkomen/aanvragen/IA-1/documenten'],
    ['werkplek', '/api/inkomen/papieren-aanvragen'],
    ['portaal', '/api/portaal/meldingen/M-1/persoonlijk-plan'],
    ['portaal', '/api/portaal/inkomen/aanvragen/IA-1/documenten'],
  ] as const)('%s, zonder sessie: 401 op %s vóórdat de body binnen is', async (soort, pad) => {
    const { basis, vraag, ontvangen } = await opzet(undefined, soort);
    const gewoon = await vraag('/api/ik', { method: 'POST', headers: { 'x-werkplek': '1' } });

    const groot = await zonderBody(basis, pad, { 'x-werkplek': '1' });
    // Wie de hele body toch stuurt, krijgt ook 401 en geen afgebroken verbinding.
    const heel = await vraag(pad, {
      method: 'POST',
      headers: { 'x-werkplek': '1', 'content-type': 'application/json' },
      body: JSON.stringify({ inhoud: 'A'.repeat(GROTE_JSON_LIMIET - 20) }),
    });

    expect(gewoon.status).toBe(401);
    expect(groot).toEqual({ status: 401, lichaam: await gewoon.json() });
    expect(heel.status).toBe(401);
    expect(ontvangen).toEqual([]);
  });

  it.each([
    ['werkplek', '/api/meldingen/M-1/documenten'],
    ['werkplek', '/api/jeugd/aanvragen/JA-1/documenten'],
    ['werkplek', '/api/inkomen/aanvragen/IA-1/documenten'],
    ['werkplek', '/api/inkomen/papieren-aanvragen'],
    ['portaal', '/api/portaal/meldingen/M-1/persoonlijk-plan'],
    ['portaal', '/api/portaal/inkomen/aanvragen/IA-1/documenten'],
  ] as const)('%s, zonder de CSRF-header: 403 op %s vóórdat de body binnen is', async (soort, pad) => {
    const { basis, vraag, sessie, ontvangen } = await opzet(undefined, soort);
    const gewoon = await vraag('/api/ik', { method: 'POST', headers: { cookie: sessie } });

    const zonderSessie = await zonderBody(basis, pad, {});
    const groot = await zonderBody(basis, pad, { cookie: sessie });

    expect(gewoon.status).toBe(403);
    expect(groot).toEqual({ status: 403, lichaam: await gewoon.json() });
    // Zonder sessie én zonder header: 403, zoals nu (de CSRF-guard komt vóór de controller).
    expect(zonderSessie).toEqual({ status: 403, lichaam: await (await vraag('/api/ik', { method: 'POST' })).json() });
    expect(ontvangen).toEqual([]);
  });

  // Een vol concept van het verslag (dreigingsmodel verslag D2, VS4): zeven keer 10.000 tekens van 3 bytes is
  // meer dan 100 kB. Het concept bijwerken en een correctie verwerken nemen het in de werkplek toch aan.
  const volConcept = () =>
    JSON.stringify({
      onderwerpen: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((letter) => ({
        letter,
        inhoud: '€'.repeat(10_000),
        herkomst: '€'.repeat(200),
      })),
    });

  it('werkplek: een vol concept in tekens van 3 bytes gaat door naar de API (VS4)', async () => {
    const { vraag, sessie, ontvangen } = await opzet(() => ({ status: 200, lichaam: {} }));
    const kop = { cookie: sessie, 'x-werkplek': '1', 'content-type': 'application/json' };
    const concept = volConcept();
    expect(Buffer.byteLength(concept)).toBeGreaterThan(100 * 1024);

    const bijwerken = await vraag('/api/meldingen/M-1/verslag', { method: 'PUT', headers: kop, body: concept });
    const verwerken = await vraag('/api/meldingen/M-1/verslag/correcties/C-1/verwerken', {
      method: 'POST',
      headers: kop,
      body: concept,
    });

    expect([bijwerken.status, verwerken.status]).toEqual([200, 200]);
    expect(ontvangen.map((o) => [o.methode, o.pad, Buffer.byteLength(o.lichaam)])).toEqual([
      ['PUT', '/meldingen/M-1/verslag', Buffer.byteLength(concept)],
      ['POST', '/meldingen/M-1/verslag/correcties/C-1/verwerken', Buffer.byteLength(concept)],
    ]);
  });

  it('werkplek: boven 1 MB op het verslag 413 (VS4)', async () => {
    const werkplek = await opzet(() => ({ status: 200, lichaam: {} }));
    const teGroot = JSON.stringify({ onderwerpen: [{ letter: 'a', inhoud: 'x'.repeat(1024 * 1024) }] });
    const antwoord = await werkplek.vraag('/api/meldingen/M-1/verslag', {
      method: 'PUT',
      headers: { cookie: werkplek.sessie, 'x-werkplek': '1', 'content-type': 'application/json' },
      body: teGroot,
    });
    expect(antwoord.status).toBe(413);
    expect(werkplek.ontvangen).toEqual([]);
  });

  it('portaal: op het pad van het verslag blijft 100 kB (VS4)', async () => {
    const portaal = await opzet(() => ({ status: 200, lichaam: {} }), 'portaal');
    const inPortaal = await portaal.vraag('/api/meldingen/M-1/verslag', {
      method: 'PUT',
      headers: { cookie: portaal.sessie, 'x-werkplek': '1', 'content-type': 'application/json' },
      body: volConcept(),
    });
    expect(inPortaal.status).toBe(413);
    expect(portaal.ontvangen).toEqual([]);
  });

  it('werkplek, zonder sessie of zonder de CSRF-header: 401 of 403 op het verslag vóórdat de body binnen is (DOC4)', async () => {
    const { basis, vraag, sessie, ontvangen } = await opzet();
    const opties = { methode: 'PUT', lengte: 1024 * 1024 - 1 };
    const gewoon401 = await vraag('/api/ik', { method: 'POST', headers: { 'x-werkplek': '1' } });
    const gewoon403 = await vraag('/api/ik', { method: 'POST', headers: { cookie: sessie } });

    const zonderSessie = await zonderBody(basis, '/api/meldingen/M-1/verslag', { 'x-werkplek': '1' }, opties);
    const zonderCsrf = await zonderBody(basis, '/api/meldingen/M-1/verslag', { cookie: sessie }, opties);

    expect(zonderSessie).toEqual({ status: 401, lichaam: await gewoon401.json() });
    expect(zonderCsrf).toEqual({ status: 403, lichaam: await gewoon403.json() });
    expect(ontvangen).toEqual([]);
  });

  it('een pad als //andere-host: 404, en de API wordt niet aangeroepen', async () => {
    const { vraag, sessie, ontvangen } = await opzet();

    expect((await vraag('/api//evil.example/x', { headers: { cookie: sessie } })).status).toBe(404);
    expect(ontvangen).toEqual([]);
  });

  it('een bijna verlopen access-token wordt eerst ververst', async () => {
    const { vraag, sessie, ontvangen, aanbieder, verstrijk } = await opzet();
    verstrijk(5 * MINUUT - 10_000);
    await vraag('/api/ik', { headers: { cookie: sessie } });

    expect(aanbieder.verversingen).toEqual(['ververs-1']);
    expect(ontvangen[0]?.headers['authorization']).toBe('Bearer toegang-2');
  });

  it('antwoordt de API niet, dan 502', async () => {
    const { vraag, sessie } = await opzet();
    api?.close();
    api?.closeAllConnections();

    const regels: Record<string, unknown>[] = [];
    vi.spyOn(console, 'error').mockImplementation((regel: string) => void regels.push(JSON.parse(regel)));
    const antwoord = await vraag('/api/ik', { headers: { cookie: sessie } });

    expect(antwoord.status).toBe(502);
    // De API weet hier niets van: alleen deze regel hoort bij het nummer op het foutscherm (AUD-009).
    expect(regels).toMatchObject([
      {
        gemeente: 'vlietdorp',
        tekst: 'de API gaf geen antwoord bij GET',
        soort: expect.stringMatching(/^TypeError/) as unknown,
        verzoek: antwoord.headers.get('x-verzoeknummer'),
      },
    ]);
  });

  it('504 als de API niet op tijd antwoordt, met een regel in de log', async () => {
    const { vraag, sessie } = await opzet();
    const regels: Record<string, unknown>[] = [];
    vi.spyOn(console, 'error').mockImplementation((regel: string) => void regels.push(JSON.parse(regel)));
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort(new DOMException('te laat', 'TimeoutError')));

    expect((await vraag('/api/ik', { headers: { cookie: sessie } })).status).toBe(504);
    expect(regels).toMatchObject([
      { tekst: 'de API gaf niet op tijd antwoord bij GET', soort: expect.stringMatching(/^TimeoutError/) as unknown },
    ]);
  });

  it('stuurt per verzoek een eigen nummer mee, en geeft het aan de browser (AUD-009)', async () => {
    const { vraag, sessie, ontvangen } = await opzet();
    const headers = { cookie: sessie, 'x-verzoeknummer': 'AAAA-AAAA-AAAA' };
    const nummers = [await vraag('/api/ik', { headers }), await vraag('/api/ik', { headers })].map((a) =>
      a.headers.get('x-verzoeknummer'),
    );

    expect(ontvangen.map((o) => o.headers['x-verzoeknummer'])).toEqual(nummers);
    expect(new Set([...nummers, 'AAAA-AAAA-AAAA']).size).toBe(3);
  });
});

// Niets met persoonsgegevens in een cache, ook niet op een gedeelde computer (dreigingsmodel verslag I5, VS1).
describe('Cache-Control: no-store (I5, VS1)', () => {
  it('op /api/*, ook als de API zelf geen Cache-Control zet, en ook bij een fout van de API', async () => {
    const { vraag, sessie } = await opzet((o) =>
      o.pad.startsWith('/meldingen/M-9') ? { status: 404, lichaam: { message: 'niet gevonden' } } : { status: 200 },
    );
    const antwoorden = [
      await vraag('/api/meldingen/M-1', { headers: { cookie: sessie } }),
      await vraag('/api/meldingen/M-9', { headers: { cookie: sessie } }),
    ];

    expect(antwoorden.map((a) => [a.status, a.headers.get('cache-control')])).toEqual([
      [200, 'no-store'],
      [404, 'no-store'],
    ]);
  });

  it('zet de API bewust iets anders, dan geeft de BFF dat door', async () => {
    const { vraag, sessie } = await opzet(() => ({ status: 200, headers: { 'cache-control': 'private, max-age=60' } }));

    expect((await vraag('/api/ik', { headers: { cookie: sessie } })).headers.get('cache-control')).toBe(
      'private, max-age=60',
    );
  });

  it('op de eigen antwoorden van de BFF: wie je bent, de gemeenten, de redirects van inloggen en elke weigering', async () => {
    const { vraag, sessie } = await opzet();
    const start = await vraag('/auth/inloggen/vlietdorp');
    const inlog = start.headers.getSetCookie()[0]?.split(';')[0] ?? '';
    const antwoorden = {
      ik: await vraag('/auth/ik', { headers: { cookie: sessie } }),
      gemeenten: await vraag('/auth/gemeenten'),
      gezondheid: await vraag('/health'),
      inloggen: start,
      terug: await vraag('/auth/terug?code=c&state=s', { headers: { cookie: inlog } }),
      zonderSessie: await vraag('/auth/ik'),
      zonderCsrf: await vraag('/api/meldingen/M-1/oppakken', { method: 'POST', headers: { cookie: sessie } }),
      andereApp: await vraag('/api/portaal/meldingen', { headers: { cookie: sessie } }),
    };
    api?.close();
    api?.closeAllConnections();
    Object.assign(antwoorden, { apiWeg: await vraag('/api/ik', { headers: { cookie: sessie } }) });

    expect(Object.fromEntries(Object.entries(antwoorden).map(([naam, a]) => [naam, a.status]))).toEqual({
      ik: 200,
      gemeenten: 200,
      gezondheid: 200,
      inloggen: 302,
      terug: 302,
      zonderSessie: 401,
      zonderCsrf: 403,
      andereApp: 404,
      apiWeg: 502,
    });
    for (const [naam, a] of Object.entries(antwoorden)) {
      expect([naam, a.headers.get('cache-control')]).toEqual([naam, 'no-store']);
    }
  });
});

describe('per app alleen de eigen routes (ADR-0026)', () => {
  it.each(['/api/portaal/meldingen', '/api/PORTAAL/meldingen', '/api/portaal'])(
    'de werkplek zet %s niet door: 404',
    async (pad) => {
      const { vraag, sessie, ontvangen } = await opzet();

      expect((await vraag(pad, { headers: { cookie: sessie } })).status).toBe(404);
      expect(ontvangen).toEqual([]);
    },
  );

  it('het portaal: een grote body alleen bij een persoonlijk plan; 200 kB elders 413 (R-020)', async () => {
    const { vraag, sessie, ontvangen } = await opzet(() => ({ status: 201, lichaam: {} }), 'portaal');
    const kop = { cookie: sessie, 'x-werkplek': '1', 'content-type': 'application/json' };
    const groot = JSON.stringify({ inhoud: 'A'.repeat(1024 * 1024) });

    const plan = await vraag('/api/portaal/meldingen/M-1/persoonlijk-plan', {
      method: 'POST',
      headers: kop,
      body: groot,
    });
    const elders = await vraag('/api/portaal/meldingen/M-1/verslag/reactie', {
      method: 'POST',
      headers: kop,
      body: JSON.stringify({ verslag: 'y'.repeat(200 * 1024) }),
    });

    expect([plan.status, elders.status]).toEqual([201, 413]);
    expect(ontvangen.map((o) => [o.pad, o.lichaam.length])).toEqual([
      ['/portaal/meldingen/M-1/persoonlijk-plan', groot.length],
    ]);
  });

  // De grote routes per app (DOC4): een route van de andere app krijgt de standaardgrens van 100 kB.
  it.each([
    ['werkplek', '/api/portaal/meldingen/M-1/persoonlijk-plan'],
    ['werkplek', '/api/portaal/inkomen/aanvragen/IA-1/documenten'],
    ['portaal', '/api/meldingen/M-1/documenten'],
    ['portaal', '/api/jeugd/aanvragen/JA-1/documenten'],
  ] as const)('%s: 200 kB naar %s (de grote route van de andere app) geeft 413', async (soort, pad) => {
    const { vraag, sessie, ontvangen } = await opzet(() => ({ status: 201, lichaam: {} }), soort);
    const antwoord = await vraag(pad, {
      method: 'POST',
      headers: { cookie: sessie, 'x-werkplek': '1', 'content-type': 'application/json' },
      body: JSON.stringify({ inhoud: 'A'.repeat(200 * 1024) }),
    });

    expect(antwoord.status).toBe(413);
    expect(ontvangen).toEqual([]);
  });

  it('het portaal zet /api/portaal/* en /api/ik door, met het token uit de eigen sessie', async () => {
    const { vraag, sessie, ontvangen } = await opzet(undefined, 'portaal');

    expect((await vraag('/api/portaal/meldingen', { headers: { cookie: sessie } })).status).toBe(200);
    expect((await vraag('/api/ik', { headers: { cookie: sessie } })).status).toBe(200);
    expect(ontvangen.map((o) => o.pad)).toEqual(['/portaal/meldingen', '/ik']);
    expect(ontvangen[0]?.headers['authorization']).toBe('Bearer toegang-1');
  });

  it.each([
    '/api/werkvoorraad',
    '/api/meldingen/M-1',
    '/api/teamwerkvoorraad',
    '/api/mijn-teams',
    '/api/taken',
    '/api/portaal/../werkvoorraad',
    '/api/portaal/../mijn-teams',
  ])('het portaal zet %s niet door: 404', async (pad) => {
    const { vraag, sessie, ontvangen } = await opzet(undefined, 'portaal');

    expect((await vraag(pad, { headers: { cookie: sessie } })).status).toBe(404);
    expect(ontvangen).toEqual([]);
  });

  it('de werkplek zet /api/mijn-teams door, met het token uit de sessie (ADR-0034)', async () => {
    const { vraag, sessie, ontvangen } = await opzet(() => ({ status: 200, lichaam: { teams: [] } }));

    const antwoord = await vraag('/api/mijn-teams', { headers: { cookie: sessie } });

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ teams: [] });
    expect(ontvangen.map((o) => [o.methode, o.pad])).toEqual([['GET', '/mijn-teams']]);
    expect(ontvangen[0]?.headers['authorization']).toBe('Bearer toegang-1');
  });

  it('de werkplek zet /api/taken door, met het token uit de sessie (W7)', async () => {
    const { vraag, sessie, ontvangen } = await opzet(() => ({ status: 200, lichaam: { taken: [] } }));

    const antwoord = await vraag('/api/taken', { headers: { cookie: sessie } });

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ taken: [] });
    expect(ontvangen.map((o) => [o.methode, o.pad])).toEqual([['GET', '/taken']]);
    expect(ontvangen[0]?.headers['authorization']).toBe('Bearer toegang-1');
  });

  it('het sessiecookie van de werkplek geldt niet in het portaal', async () => {
    const werkplek = await opzet();
    const werkplekSessie = werkplek.sessie;
    await app?.close();
    api?.close();
    const { vraag, ontvangen } = await opzet(undefined, 'portaal');

    expect(werkplekSessie).toMatch(/^werkplek_sessie=/);
    expect((await vraag('/api/portaal/meldingen', { headers: { cookie: werkplekSessie } })).status).toBe(401);
    expect(ontvangen).toEqual([]);
  });
});

// Besluit B3 (#265; ADR-0030, aanvulling 2026-12-04): op de twee routes met de grote body wacht de BFF 45 seconden op
// de API, elders 10. Onder de 60 seconden van nginx.
describe('de time-out naar de API (B3)', () => {
  it.each([
    ['werkplek', 'POST', '/meldingen/M-1/documenten', GROTE_TIMEOUT_MS],
    ['werkplek', 'POST', '/jeugd/aanvragen/JA-1/documenten', GROTE_TIMEOUT_MS],
    ['werkplek', 'POST', '/meldingen/M-1/documenten/', GROTE_TIMEOUT_MS],
    ['portaal', 'POST', '/portaal/meldingen/M-1/persoonlijk-plan', GROTE_TIMEOUT_MS],
    ['portaal', 'POST', '/portaal/inkomen/aanvragen/IA-1/documenten', GROTE_TIMEOUT_MS],
    ['portaal', 'POST', '/portaal/inkomen/aanvragen', TIMEOUT_MS],
    ['werkplek', 'POST', '/portaal/inkomen/aanvragen/IA-1/documenten', TIMEOUT_MS],
    ['werkplek', 'GET', '/meldingen/M-1/documenten', TIMEOUT_MS],
    ['werkplek', 'POST', '/meldingen/M-1/documenten/DOC-1/vrijgeven', TIMEOUT_MS],
    ['werkplek', 'POST', '/meldingen/M-1/oppakken', TIMEOUT_MS],
    ['werkplek', 'PUT', '/meldingen/M-1/verslag', TIMEOUT_MS],
    ['portaal', 'POST', '/meldingen/M-1/documenten', TIMEOUT_MS],
    ['werkplek', 'POST', '/portaal/meldingen/M-1/persoonlijk-plan', TIMEOUT_MS],
  ] as const)('%s %s %s: %i ms', (soort, methode, pad, verwacht) => {
    expect(timeoutVoor(soort, methode, pad)).toBe(verwacht);
  });

  it('45 seconden, onder de 60 van nginx; elders 10', () => {
    expect([TIMEOUT_MS, GROTE_TIMEOUT_MS]).toEqual([10_000, 45_000]);
  });

  it.each([
    ['werkplek', '/api/meldingen/M-1/documenten', GROTE_TIMEOUT_MS],
    ['werkplek', '/api/meldingen/M-1/oppakken', TIMEOUT_MS],
    ['portaal', '/api/portaal/meldingen/M-1/persoonlijk-plan', GROTE_TIMEOUT_MS],
  ] as const)('%s: POST %s wacht %i ms op de API', async (soort, pad, verwacht) => {
    const { vraag, sessie } = await opzet(() => ({ status: 201, lichaam: {} }), soort);
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    try {
      const antwoord = await vraag(`${pad}?x=1`, {
        method: 'POST',
        headers: { cookie: sessie, 'x-werkplek': '1', 'content-type': 'application/json' },
        body: JSON.stringify({ inhoud: 'A' }),
      });

      expect(antwoord.status).toBe(201);
      expect(timeout.mock.calls).toEqual([[verwacht]]);
    } finally {
      timeout.mockRestore();
    }
  });
});
