import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import { leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';

// Berichten in het portaal tegen de echte Keycloak en database (job omgeving; R-021, ADR-0031): melden met
// instemming geeft een bericht met de ontvangstbevestiging; de voorkeur voor een kennisgeving instellen; de
// negatieve tests uit security.md. Het adres staat nooit in de audit.

const configuratie = leesConfiguratie(process.env);
const vlietdorp: GemeenteId = parseGemeente(
  'vlietdorp',
  configuratie.gemeenten.map((g) => g.gemeente),
);

let databases: GemeenteDatabases;
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;
let melding = '';

async function vraag(methode: string, pad: string, gebruiker?: string, body?: unknown): Promise<Response> {
  return fetch(`${basis}${pad}`, {
    method: methode,
    headers: {
      ...(gebruiker ? { authorization: `Bearer ${gebruikers[gebruiker]?.token ?? ''}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

beforeAll(async () => {
  gebruikers = await meldAan([
    ['vlietdorp', 'sam'],
    ['vlietdorp', 'noor'],
    ['vlietdorp', 'fatima'],
  ]);
  databases = new GemeenteDatabases(configuratie);
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
  const gemeld = await vraag('POST', '/portaal/meldingen', 'sam', {
    hulpvraag: 'Synthetische hulpvraag voor berichten',
    melding: { voor: 'zichzelf' },
    instemmingPortaal: true,
  });
  expect(gemeld.status).toBe(201);
  melding = ((await gemeld.json()) as { id: string }).id;
});

afterAll(async () => {
  await app?.close();
  await databases?.onModuleDestroy();
});

describe('berichten in het portaal (R-021, GC-051 verwachting 1)', () => {
  it('Sam ziet de ontvangstbevestiging als bericht, zonder de hulpvraag', async () => {
    const lijst = (await (await vraag('GET', '/portaal/berichten', 'sam')).json()) as { id: string; melding: string }[];
    expect(lijst.map((b) => b.melding)).toContain(melding);

    const antwoord = await vraag('GET', `/portaal/berichten/B-${melding}`, 'sam');
    expect(antwoord.status).toBe(200);
    const bericht = (await antwoord.json()) as { soort: string; inhoud: { meldingsdatum: string } };
    expect(bericht.soort).toBe('ontvangstbevestiging');
    expect(JSON.stringify(bericht)).not.toContain('Synthetische hulpvraag');
    expect(JSON.stringify(bericht)).not.toContain('persoon');
  });

  it('Noor ziet het bericht van Sam niet: 404; een consulent 403; zonder token 401', async () => {
    expect((await vraag('GET', `/portaal/berichten/B-${melding}`, 'noor')).status).toBe(404);
    expect((await vraag('GET', '/portaal/berichten', 'fatima')).status).toBe(403);
    expect((await vraag('GET', '/portaal/berichten')).status).toBe(401);
  });

  it('de voorkeur instellen en afmelden; zonder adres aanmelden 422; het adres niet in de audit', async () => {
    expect((await vraag('PUT', '/portaal/kennisgeving', 'sam', { wilKennisgeving: true })).status).toBe(422);
    const aan = await vraag('PUT', '/portaal/kennisgeving', 'sam', {
      adres: 'sam.jansen@example.org',
      wilKennisgeving: true,
    });
    expect(aan.status).toBe(200);
    expect(await (await vraag('GET', '/portaal/kennisgeving', 'sam')).json()).toEqual({
      adres: 'sam.jansen@example.org',
      wilKennisgeving: true,
    });
    expect((await vraag('PUT', '/portaal/kennisgeving', 'sam', { wilKennisgeving: false })).status).toBe(200);
    expect(await (await vraag('GET', '/portaal/kennisgeving', 'sam')).json()).toEqual({
      adres: null,
      wilKennisgeving: false,
    });

    const audit = await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .selectAll()
      .where('objecttype', '=', 'kennisgeving')
      .execute();
    expect(audit.length).toBeGreaterThan(0);
    expect(JSON.stringify(audit)).not.toContain('example.org');
  });
});
