import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';

// Tegen de echte Keycloak uit infra/compose (job omgeving). Wachtwoorden zijn per run
// willekeurig en worden via de Admin REST API gezet; niets staat in de repo (ADR-0014).
const keycloak = (process.env['KEYCLOAK_URL'] ?? '').replace(/\/$/, '');
const beheerder = process.env['KEYCLOAK_ADMIN_USER'] ?? '';
const beheerwachtwoord = process.env['KEYCLOAK_ADMIN_PASSWORD'] ?? '';

async function formulier(url: string, velden: Record<string, string>): Promise<Record<string, unknown>> {
  const antwoord = await fetch(url, { method: 'POST', body: new URLSearchParams(velden) });
  if (!antwoord.ok) throw new Error(`${url}: ${antwoord.status}`);
  return (await antwoord.json()) as Record<string, unknown>;
}

async function zetWachtwoord(beheertoken: string, realm: string, gebruiker: string, wachtwoord: string): Promise<void> {
  const kop = { authorization: `Bearer ${beheertoken}`, 'content-type': 'application/json' };
  const lijst = (await (
    await fetch(`${keycloak}/admin/realms/${realm}/users?username=${gebruiker}&exact=true`, { headers: kop })
  ).json()) as { id: string }[];
  const id = lijst[0]?.id;
  if (!id) throw new Error(`Gebruiker ${gebruiker} niet gevonden in realm ${realm}`);
  const antwoord = await fetch(`${keycloak}/admin/realms/${realm}/users/${id}/reset-password`, {
    method: 'PUT',
    headers: kop,
    body: JSON.stringify({ type: 'password', value: wachtwoord, temporary: false }),
  });
  if (antwoord.status !== 204) throw new Error(`Wachtwoord zetten voor ${gebruiker}: ${antwoord.status}`);
}

async function tokenVoor(realm: string, gebruiker: string, wachtwoord: string): Promise<string> {
  const antwoord = await formulier(`${keycloak}/realms/${realm}/protocol/openid-connect/token`, {
    grant_type: 'password',
    client_id: 'testclient',
    username: gebruiker,
    password: wachtwoord,
    scope: 'openid',
  });
  return antwoord['access_token'] as string;
}

/** Past de payload aan zonder opnieuw te ondertekenen. */
function vervals(token: string, aanpassen: (payload: Record<string, unknown>) => void): string {
  const [kop, inhoud, handtekening] = token.split('.');
  const payload = JSON.parse(Buffer.from(inhoud ?? '', 'base64url').toString('utf8')) as Record<string, unknown>;
  aanpassen(payload);
  return [kop, Buffer.from(JSON.stringify(payload)).toString('base64url'), handtekening].join('.');
}

const tokens: Record<string, string> = {};
let app: INestApplication;
let basis: string;

beforeAll(async () => {
  const beheer = await formulier(`${keycloak}/realms/master/protocol/openid-connect/token`, {
    grant_type: 'password',
    client_id: 'admin-cli',
    username: beheerder,
    password: beheerwachtwoord,
  });
  const beheertoken = beheer['access_token'] as string;

  for (const [realm, gebruiker] of [
    ['vlietdorp', 'fatima'],
    ['vlietdorp', 'tara'],
    ['heuvelstad', 'iris'],
  ] as const) {
    const wachtwoord = randomBytes(18).toString('base64url');
    await zetWachtwoord(beheertoken, realm, gebruiker, wachtwoord);
    tokens[gebruiker] = await tokenVoor(realm, gebruiker, wachtwoord);
  }

  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
});

afterAll(async () => {
  await app?.close();
});

const ik = async (token?: string) =>
  fetch(`${basis}/ik`, token ? { headers: { authorization: `Bearer ${token}` } } : undefined);

describe('authenticatie tegen Keycloak', () => {
  it('fatima (Vlietdorp, consulent): 200, gemeente vlietdorp', async () => {
    const antwoord = await ik(tokens['fatima']);

    expect(antwoord.status).toBe(200);
    const lichaam = (await antwoord.json()) as { gemeente: string; rollen: string[]; id: string };
    expect(lichaam.gemeente).toBe('vlietdorp');
    expect(lichaam.rollen).toContain('consulent');
    expect(lichaam.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('iris (Heuvelstad): 200, gemeente heuvelstad; de issuer bepaalt de gemeente', async () => {
    const antwoord = await ik(tokens['iris']);

    expect(antwoord.status).toBe(200);
    expect(((await antwoord.json()) as { gemeente: string }).gemeente).toBe('heuvelstad');
  });

  it('tara (Vlietdorp, teamleider): 200 met rol teamleider', async () => {
    const antwoord = await ik(tokens['tara']);

    expect(antwoord.status).toBe(200);
    expect(((await antwoord.json()) as { rollen: string[] }).rollen).toContain('teamleider');
  });

  it('zonder token: 401', async () => {
    expect((await ik()).status).toBe(401);
  });

  it('een Heuvelstad-token met de issuer van Vlietdorp erin geschreven: 401', async () => {
    const vervalst = vervals(tokens['iris'] ?? '', (payload) => {
      payload['iss'] = String(payload['iss']).replace('/realms/heuvelstad', '/realms/vlietdorp');
    });

    expect((await ik(vervalst)).status).toBe(401);
  });

  it('een token met een rol erbij geschreven, zonder nieuwe handtekening: 401', async () => {
    const vervalst = vervals(tokens['fatima'] ?? '', (payload) => {
      payload['realm_access'] = { roles: ['consulent', 'teamleider'] };
    });

    expect((await ik(vervalst)).status).toBe(401);
  });
});
