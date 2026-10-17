import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import {
  hefBlokkadeOp,
  isGeblokkeerd,
  meldAan,
  probeerWachtwoord,
  type TestGebruiker,
  zetWachtwoord,
} from '../testhulp/keycloak.testhulp.js';

// Tegen de echte Keycloak uit infra/compose (job omgeving).

/** Past de payload aan zonder opnieuw te ondertekenen. */
function vervals(token: string, aanpassen: (payload: Record<string, unknown>) => void): string {
  const [kop, inhoud, handtekening] = token.split('.');
  const payload = JSON.parse(Buffer.from(inhoud ?? '', 'base64url').toString('utf8')) as Record<string, unknown>;
  aanpassen(payload);
  return [kop, Buffer.from(JSON.stringify(payload)).toString('base64url'), handtekening].join('.');
}

let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;

beforeAll(async () => {
  gebruikers = await meldAan([
    ['vlietdorp', 'fatima'],
    ['vlietdorp', 'tara'],
    ['heuvelstad', 'iris'],
  ]);
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
});

afterAll(async () => {
  await app?.close();
});

const token = (gebruiker: string) => gebruikers[gebruiker]?.token ?? '';
const ik = async (bearer?: string) =>
  fetch(`${basis}/ik`, bearer ? { headers: { authorization: `Bearer ${bearer}` } } : undefined);

describe('authenticatie tegen Keycloak', () => {
  it('fatima (Vlietdorp, consulent): 200, gemeente vlietdorp', async () => {
    const antwoord = await ik(token('fatima'));

    expect(antwoord.status).toBe(200);
    const lichaam = (await antwoord.json()) as { gemeente: string; rollen: string[]; id: string };
    expect(lichaam.gemeente).toBe('vlietdorp');
    expect(lichaam.rollen).toContain('consulent');
    expect(lichaam.id).toBe(gebruikers['fatima']?.id);
  });

  it('iris (Heuvelstad): 200, gemeente heuvelstad; de issuer bepaalt de gemeente', async () => {
    const antwoord = await ik(token('iris'));

    expect(antwoord.status).toBe(200);
    expect(((await antwoord.json()) as { gemeente: string }).gemeente).toBe('heuvelstad');
  });

  it('tara (Vlietdorp, teamleider): 200 met rol teamleider', async () => {
    const antwoord = await ik(token('tara'));

    expect(antwoord.status).toBe(200);
    expect(((await antwoord.json()) as { rollen: string[] }).rollen).toContain('teamleider');
  });

  it('zonder token: 401', async () => {
    expect((await ik()).status).toBe(401);
  });

  it('een Heuvelstad-token met de issuer van Vlietdorp erin geschreven: 401', async () => {
    const vervalst = vervals(token('iris'), (payload) => {
      payload['iss'] = String(payload['iss']).replace('/realms/heuvelstad', '/realms/vlietdorp');
    });

    expect((await ik(vervalst)).status).toBe(401);
  });

  it('een token met een rol erbij geschreven, zonder nieuwe handtekening: 401', async () => {
    const vervalst = vervals(token('fatima'), (payload) => {
      payload['realm_access'] = { roles: ['consulent', 'teamleider'] };
    });

    expect((await ik(vervalst)).status).toBe(401);
  });
});

// Dreigingsmodel M1: na herhaald een fout wachtwoord blokkeert Keycloak het account tijdelijk,
// ook voor het juiste wachtwoord. Daan wordt na afloop weer vrijgegeven; de integratietests
// draaien na elkaar (fileParallelism: false), dus geen andere test merkt de blokkade.
describe('brute-forcebescherming in de realm', () => {
  let daan: { id: string; wachtwoord: string } | undefined;

  afterAll(async () => {
    if (daan) await hefBlokkadeOp('vlietdorp', daan.id);
  });

  it('na vijf keer een fout wachtwoord is het account geblokkeerd, ook voor het juiste wachtwoord', async () => {
    daan = await zetWachtwoord('vlietdorp', 'daan');
    expect(await probeerWachtwoord('vlietdorp', 'daan', daan.wachtwoord)).toBe(true);

    for (let poging = 0; poging < 5; poging++) {
      expect(await probeerWachtwoord('vlietdorp', 'daan', `fout-${poging}`)).toBe(false);
    }

    expect(await isGeblokkeerd('vlietdorp', daan.id)).toBe(true);
    expect(await probeerWachtwoord('vlietdorp', 'daan', daan.wachtwoord)).toBe(false);
  });

  it('na opheffen van de blokkade werkt het juiste wachtwoord weer', async () => {
    if (!daan) throw new Error('Vorige test niet gedraaid');
    await hefBlokkadeOp('vlietdorp', daan.id);

    expect(await probeerWachtwoord('vlietdorp', 'daan', daan.wachtwoord)).toBe(true);
  });
});
