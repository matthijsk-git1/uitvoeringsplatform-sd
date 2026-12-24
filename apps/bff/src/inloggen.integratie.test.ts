import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from './app.module.js';
import { pasInstellingenToe } from './app-instellingen.js';
import { leesConfiguratie } from './configuratie.js';

// Tegen de echte Keycloak en de draaiende API (job omgeving). Het inlogformulier van Keycloak
// wordt met gewone HTTP-verzoeken ingevuld; de browser komt met de browserdriver (ADR-0006).
// Twee BFF-processen, zoals in productie: de werkplek en het portaal (ADR-0026).
const keycloak = (process.env['KEYCLOAK_URL'] ?? '').replace(/\/$/, '');
const configuratie = leesConfiguratie({ ...process.env, BFF_APP: 'werkplek' });
const portaalConfiguratie = leesConfiguratie({ ...process.env, BFF_APP: 'portaal' });
const wachtwoorden = new Map<string, string>();

let app: INestApplication;
let portaalApp: INestApplication;
let bff: string;
let portaal: string;

async function zetWachtwoord(realm: string, gebruiker: string): Promise<void> {
  const beheer = (await (
    await fetch(`${keycloak}/realms/master/protocol/openid-connect/token`, {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'password',
        client_id: 'admin-cli',
        username: process.env['KEYCLOAK_ADMIN_USER'] ?? '',
        password: process.env['KEYCLOAK_ADMIN_PASSWORD'] ?? '',
      }),
    })
  ).json()) as { access_token: string };
  const kop = { authorization: `Bearer ${beheer.access_token}`, 'content-type': 'application/json' };
  const [gevonden] = (await (
    await fetch(`${keycloak}/admin/realms/${realm}/users?username=${gebruiker}&exact=true`, { headers: kop })
  ).json()) as { id: string }[];
  const wachtwoord = randomBytes(18).toString('base64url');
  const gezet = await fetch(`${keycloak}/admin/realms/${realm}/users/${gevonden?.id}/reset-password`, {
    method: 'PUT',
    headers: kop,
    body: JSON.stringify({ type: 'password', value: wachtwoord, temporary: false }),
  });
  if (gezet.status !== 204) throw new Error(`Wachtwoord zetten voor ${gebruiker}: ${gezet.status}`);
  wachtwoorden.set(gebruiker, wachtwoord);
}

/** Een eenvoudige cookiepot per partij (BFF of Keycloak). */
class Pot {
  readonly #cookies = new Map<string, string>();
  neem(antwoord: Response): void {
    for (const regel of antwoord.headers.getSetCookie()) {
      const [paar = ''] = regel.split(';');
      const is = paar.indexOf('=');
      const [naam, waarde] = [paar.slice(0, is), paar.slice(is + 1)];
      if (/Max-Age=0/i.test(regel) || waarde === '') this.#cookies.delete(naam);
      else this.#cookies.set(naam, waarde);
    }
  }
  get kop(): string {
    return [...this.#cookies].map(([n, w]) => `${n}=${w}`).join('; ');
  }
  heeft(naam: string): boolean {
    return this.#cookies.has(naam);
  }
}

const html = (tekst: string): string => tekst.replace(/&amp;/g, '&');

/** Doorloopt de inlog bij Keycloak tot de terugkeer naar de werkplek; geeft die URL terug. */
async function inloggenBijKeycloak(autorisatieUrl: string, gebruiker: string): Promise<URL> {
  const kc = new Pot();
  const pagina = await fetch(autorisatieUrl, { redirect: 'manual' });
  kc.neem(pagina);
  const actie = /<form[^>]*id="kc-form-login"[^>]*action="([^"]+)"/.exec(await pagina.text())?.[1];
  if (!actie) throw new Error(`Geen inlogformulier (${pagina.status})`);
  const verstuurd = await fetch(html(actie), {
    method: 'POST',
    redirect: 'manual',
    headers: { cookie: kc.kop, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username: gebruiker, password: wachtwoorden.get(gebruiker) ?? '', credentialId: '' }),
  });
  const terug = verstuurd.headers.get('location');
  if (verstuurd.status !== 302 || !terug) throw new Error(`Inloggen bij Keycloak: ${verstuurd.status}`);
  return new URL(terug);
}

/** Volledige inlog via een BFF; geeft de cookiepot van de BFF en de laatste doorverwijzing terug. */
async function inloggenVia(
  basis: string,
  redirectUri: string,
  gemeente: string,
  gebruiker: string,
  /** Bijvoorbeeld `?bericht=...`: het doel na het inloggen. */
  zoek = '',
): Promise<{ pot: Pot; naar: string }> {
  const pot = new Pot();
  const start = await fetch(`${basis}/auth/inloggen/${gemeente}${zoek}`, { redirect: 'manual' });
  pot.neem(start);
  const terug = await inloggenBijKeycloak(start.headers.get('location') ?? '', gebruiker);
  expect(`${terug.origin}${terug.pathname}`).toBe(redirectUri);
  const klaar = await fetch(`${basis}/auth/terug${terug.search}`, { redirect: 'manual', headers: { cookie: pot.kop } });
  expect(klaar.status).toBe(302);
  pot.neem(klaar);
  return { pot, naar: klaar.headers.get('location') ?? '' };
}

const logIn = async (gemeente: string, gebruiker: string): Promise<Pot> =>
  (await inloggenVia(bff, configuratie.redirectUri, gemeente, gebruiker)).pot;
const logInPortaal = (gemeente: string, gebruiker: string, zoek = '') =>
  inloggenVia(portaal, portaalConfiguratie.redirectUri, gemeente, gebruiker, zoek);

beforeAll(async () => {
  await zetWachtwoord('vlietdorp', 'fatima');
  await zetWachtwoord('heuvelstad', 'iris');
  await zetWachtwoord('vlietdorp', 'kees');
  app = await NestFactory.create(AppModule.met(configuratie), { logger: false });
  pasInstellingenToe(app, configuratie);
  await app.listen(0, '127.0.0.1');
  bff = await app.getUrl();
  portaalApp = await NestFactory.create(AppModule.met(portaalConfiguratie), { logger: false });
  pasInstellingenToe(portaalApp, portaalConfiguratie);
  await portaalApp.listen(0, '127.0.0.1');
  portaal = await portaalApp.getUrl();
});

afterAll(async () => {
  await app?.close();
  await portaalApp?.close();
});

describe('inloggen in de werkplek via Keycloak (ADR-0018)', () => {
  it('fatima logt in bij Vlietdorp en is consulent van Vlietdorp', async () => {
    const pot = await logIn('vlietdorp', 'fatima');

    expect(pot.heeft('werkplek_sessie')).toBe(true);
    const ik = await fetch(`${bff}/auth/ik`, { headers: { cookie: pot.kop } });
    expect(ik.status).toBe(200);
    expect(await ik.json()).toEqual({ gemeente: 'vlietdorp', rollen: ['consulent'] });
  });

  it('iris logt in bij Heuvelstad en is van Heuvelstad', async () => {
    const pot = await logIn('heuvelstad', 'iris');

    expect(await (await fetch(`${bff}/auth/ik`, { headers: { cookie: pot.kop } })).json()).toEqual({
      gemeente: 'heuvelstad',
      rollen: ['consulent'],
    });
  });

  it('fatima kan niet inloggen via Heuvelstad: zij bestaat daar niet', async () => {
    const start = await fetch(`${bff}/auth/inloggen/heuvelstad`, { redirect: 'manual' });

    await expect(inloggenBijKeycloak(start.headers.get('location') ?? '', 'fatima')).rejects.toThrow();
  });

  it('Keycloak eist PKCE: zonder code_challenge geen inlogformulier', async () => {
    const start = await fetch(`${bff}/auth/inloggen/vlietdorp`, { redirect: 'manual' });
    const zonder = new URL(start.headers.get('location') ?? '');
    zonder.searchParams.delete('code_challenge');
    zonder.searchParams.delete('code_challenge_method');
    const antwoord = await fetch(zonder, { redirect: 'manual' });

    expect(await antwoord.text()).not.toContain('kc-form-login');
    if (antwoord.status === 302) expect(antwoord.headers.get('location')).toContain('error=invalid_request');
  });

  it('een gemanipuleerde state: 400 en geen sessie', async () => {
    const pot = new Pot();
    const start = await fetch(`${bff}/auth/inloggen/vlietdorp`, { redirect: 'manual' });
    pot.neem(start);
    const terug = await inloggenBijKeycloak(start.headers.get('location') ?? '', 'fatima');
    terug.searchParams.set('state', 'vervalst');
    const antwoord = await fetch(`${bff}/auth/terug${terug.search}`, {
      redirect: 'manual',
      headers: { cookie: pot.kop },
    });

    expect(antwoord.status).toBe(400);
    pot.neem(antwoord);
    expect(pot.heeft('werkplek_sessie')).toBe(false);
  });

  it('uitloggen: sessie weg en een uitlog-URL bij de realm', async () => {
    const pot = await logIn('vlietdorp', 'fatima');
    const antwoord = await fetch(`${bff}/auth/uitloggen`, {
      method: 'POST',
      headers: { cookie: pot.kop, 'x-werkplek': '1' },
    });

    expect(antwoord.status).toBe(200);
    const { uitlogUrl } = (await antwoord.json()) as { uitlogUrl: string };
    expect(uitlogUrl.startsWith(`${keycloak}/realms/vlietdorp/protocol/openid-connect/logout`)).toBe(true);
    expect((await fetch(`${bff}/auth/ik`, { headers: { cookie: pot.kop } })).status).toBe(401);
  });
});

describe('/api/* via de BFF naar de echte API (ADR-0018)', () => {
  it('fatima haalt haar werkvoorraad op met alleen het sessiecookie', async () => {
    const pot = await logIn('vlietdorp', 'fatima');
    const antwoord = await fetch(`${bff}/api/werkvoorraad?peildatum=2026-11-16`, { headers: { cookie: pot.kop } });

    expect(antwoord.status).toBe(200);
    const lichaam = (await antwoord.json()) as { peildatum: string; meldingen: unknown[] };
    expect(lichaam.peildatum).toBe('2026-11-16');
    expect(Array.isArray(lichaam.meldingen)).toBe(true);
  });

  it('weigeringen van de API komen ongewijzigd door: een onbekende melding is 404', async () => {
    const pot = await logIn('vlietdorp', 'fatima');

    expect((await fetch(`${bff}/api/meldingen/bestaat-niet`, { headers: { cookie: pot.kop } })).status).toBe(404);
  });

  it('oppakken zonder de CSRF-header: 403 van de BFF', async () => {
    const pot = await logIn('vlietdorp', 'fatima');

    expect(
      (await fetch(`${bff}/api/meldingen/bestaat-niet/oppakken`, { method: 'POST', headers: { cookie: pot.kop } }))
        .status,
    ).toBe(403);
  });

  // plan-werkplek-zaak-en-verslag.md stap 2, dreigingsmodel verslag D2: wat het verslagscherm stuurt als alle zeven
  // onderwerpen vol zijn (10.000 tekens met accenten en regeleinden, vooral tekens van 3 bytes, samen ruim 100 kB),
  // komt door de BFF en wordt door de API gelezen en gevalideerd. De grens van het domein is 10.000 tekens per
  // onderwerp, niet een aantal bytes: met tekens van meer bytes is het lichaam groter dan de standaard van 100 kB. Zonder melding van fatima eindigt het bij de toegang (404, met een auditregel); een lichaam dat
  // de API niet heeft gelezen of niet past, gaf 413 of 400. Bewaren en teruglezen toetst de API zelf
  // (`verslag.integratie.test.ts`, "een vol concept"); hier geen melding, want de BFF heeft geen database.
  it('een vol verslag komt door de BFF tot de toegangscontrole van de API: 404, niet 413 of 400', async () => {
    const pot = await logIn('vlietdorp', 'fatima');
    const regel = `Synthetisch: één café, ’s ochtends geëvalueerd — ${'€'.repeat(40)}\n`;
    const vol = {
      conceptversie: null,
      onderwerpen: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((letter) => ({
        letter,
        inhoud: regel.repeat(200).slice(0, 10_000),
        herkomst: 'gesprek',
      })),
    };
    const verstuur = (lichaam: unknown) =>
      fetch(`${bff}/api/meldingen/bestaat-niet/verslag`, {
        method: 'PUT',
        headers: { cookie: pot.kop, 'X-Werkplek': '1', 'content-type': 'application/json' },
        body: JSON.stringify(lichaam),
      });
    expect(Buffer.byteLength(JSON.stringify(vol))).toBeGreaterThan(100 * 1024);

    expect((await verstuur(vol)).status).toBe(404);
    // Hetzelfde lichaam met één veld dat de API niet kent: dan leest en weigert de API het (400).
    expect((await verstuur({ ...vol, extra: true })).status).toBe(400);
  });

  it('zonder sessie: 401, ook als de browser zelf een bearer-token meestuurt', async () => {
    expect((await fetch(`${bff}/api/werkvoorraad`, { headers: { authorization: 'Bearer iets' } })).status).toBe(401);
  });
});

describe('terug naar dezelfde zaak na het inloggen in de werkplek (ADR-0018, aanvulling 2026-12-25; AUD-064)', () => {
  const naarMet = async (zoek: string) =>
    (await inloggenVia(bff, configuratie.redirectUri, 'vlietdorp', 'fatima', zoek)).naar;

  it('fatima opende het verslag van een zaak zonder sessie: na het inloggen staat ze daar weer', async () => {
    expect(await naarMet('?scherm=verslag&zaak=M-1')).toBe(`${configuratie.appUrl}/meldingen/M-1/verslag`);
  });

  it('een adres als nummer: gewoon inloggen, naar de werkplek zelf (KG12)', async () => {
    expect(await naarMet(`?scherm=verslag&zaak=${encodeURIComponent('//elders.example')}`)).toBe(
      `${configuratie.appUrl}/`,
    );
  });
});

describe('inloggen in het portaal via Keycloak, met de client portaal (ADR-0026)', () => {
  it('kees logt in bij Vlietdorp: een sessie van het portaal, inwoner van Vlietdorp', async () => {
    const { pot, naar } = await logInPortaal('vlietdorp', 'kees');

    expect(naar).toBe(`${portaalConfiguratie.appUrl}/`);
    expect(pot.heeft('portaal_sessie')).toBe(true);
    expect(pot.heeft('werkplek_sessie')).toBe(false);
    const ik = await fetch(`${portaal}/auth/ik`, { headers: { cookie: pot.kop } });
    expect(await ik.json()).toEqual({ gemeente: 'vlietdorp', rollen: expect.arrayContaining(['inwoner']) });
  });

  it('kees logt in via de link uit de kennisgeving: na het inloggen bij het bericht (ADR-0031, aanvulling 2026-12-05)', async () => {
    const { naar, pot } = await logInPortaal('vlietdorp', 'kees', '?bericht=B-uit-de-kennisgeving');
    expect(naar).toBe(`${portaalConfiguratie.appUrl}/berichten/B-uit-de-kennisgeving`);
    expect(pot.heeft('portaal_sessie')).toBe(true);
  });

  it('een adres als bericht: gewoon inloggen, naar het portaal zelf (KG12)', async () => {
    const { naar } = await logInPortaal(
      'vlietdorp',
      'kees',
      `?bericht=${encodeURIComponent('https://elders.example')}`,
    );
    expect(naar).toBe(`${portaalConfiguratie.appUrl}/`);
  });

  it('kees haalt de eigen gegevens op via het portaal: het token van de client portaal draagt het BSN', async () => {
    const { pot } = await logInPortaal('vlietdorp', 'kees');
    const antwoord = await fetch(`${portaal}/api/portaal/mijn-gegevens`, { headers: { cookie: pot.kop } });

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toMatchObject({ voornamen: 'Kees', achternaam: 'de Hoop', herkomst: 'brp' });
  });

  it('het portaal zet routes van de werkplek niet door', async () => {
    const { pot } = await logInPortaal('vlietdorp', 'kees');

    expect((await fetch(`${portaal}/api/werkvoorraad`, { headers: { cookie: pot.kop } })).status).toBe(404);
  });

  it('fatima (consulent) in het portaal: geweigerd, geen sessie', async () => {
    const { pot, naar } = await logInPortaal('vlietdorp', 'fatima');

    expect(naar).toBe(`${portaalConfiguratie.appUrl}/?inloggen=geweigerd`);
    expect(pot.heeft('portaal_sessie')).toBe(false);
  });

  it('kees (inwoner) in de werkplek: geweigerd, geen sessie', async () => {
    const { pot, naar } = await inloggenVia(bff, configuratie.redirectUri, 'vlietdorp', 'kees');

    expect(naar).toBe(`${configuratie.appUrl}/?inloggen=geweigerd`);
    expect(pot.heeft('werkplek_sessie')).toBe(false);
  });
});
