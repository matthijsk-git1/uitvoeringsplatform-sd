import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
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
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', toegestaan);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', toegestaan);

let databases: GemeenteDatabases;
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;
let melding = '';
/** Het ID van de ontvangstbevestiging: een eigen ID, niet afgeleid van de melding (KG11). */
let bericht = '';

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
    ['vlietdorp', 'kees'],
    ['vlietdorp', 'marieke'],
    ['vlietdorp', 'fatima'],
    ['heuvelstad', 'anita'],
  ]);
  databases = new GemeenteDatabases(configuratie);
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
  const gemeld = await vraag('POST', '/portaal/meldingen', 'kees', {
    hulpvraag: 'Synthetische hulpvraag voor berichten',
    melding: { voor: 'zichzelf' },
    instemmingPortaal: true,
  });
  expect(gemeld.status).toBe(201);
  melding = ((await gemeld.json()) as { id: string }).id;
  const lijst = (await (await vraag('GET', '/portaal/berichten', 'kees')).json()) as { id: string; melding: string }[];
  bericht = lijst.find((b) => b.melding === melding)?.id ?? '';
  expect(bericht).not.toBe('');
  expect(bericht).not.toContain(melding);
});

afterAll(async () => {
  await app?.close();
  await databases?.onModuleDestroy();
});

describe('berichten in het portaal (R-021, GC-051 verwachting 1)', () => {
  it('Kees ziet de ontvangstbevestiging als bericht, zonder de hulpvraag', async () => {
    const lijst = (await (await vraag('GET', '/portaal/berichten', 'kees')).json()) as {
      id: string;
      melding: string;
    }[];
    expect(lijst.map((b) => b.melding)).toContain(melding);

    const antwoord = await vraag('GET', `/portaal/berichten/${bericht}`, 'kees');
    expect(antwoord.status).toBe(200);
    const inhoud = (await antwoord.json()) as { soort: string; inhoud: { meldingsdatum: string } };
    expect(inhoud.soort).toBe('ontvangstbevestiging');
    expect(JSON.stringify(inhoud)).not.toContain('Synthetische hulpvraag');
    expect(inhoud).not.toHaveProperty('persoon');
  });

  it('Marieke ziet het bericht van Kees niet: 404; een consulent 403; zonder token 401', async () => {
    expect((await vraag('GET', `/portaal/berichten/${bericht}`, 'marieke')).status).toBe(404);
    expect((await vraag('GET', '/portaal/berichten', 'fatima')).status).toBe(403);
    expect((await vraag('GET', '/portaal/berichten')).status).toBe(401);
  });

  it('de voorkeur instellen en afmelden; zonder adres aanmelden 422; het adres niet in de audit', async () => {
    expect((await vraag('PUT', '/portaal/kennisgeving', 'kees', { wilKennisgeving: true })).status).toBe(422);
    const aan = await vraag('PUT', '/portaal/kennisgeving', 'kees', {
      adres: 'kees.dehoop@example.org',
      wilKennisgeving: true,
    });
    expect(aan.status).toBe(200);
    expect(await (await vraag('GET', '/portaal/kennisgeving', 'kees')).json()).toEqual({
      adres: 'kees.dehoop@example.org',
      wilKennisgeving: true,
      opnieuwInstellen: false,
    });
    expect((await vraag('PUT', '/portaal/kennisgeving', 'kees', { wilKennisgeving: false })).status).toBe(200);
    expect(await (await vraag('GET', '/portaal/kennisgeving', 'kees')).json()).toEqual({
      adres: null,
      wilKennisgeving: false,
      opnieuwInstellen: false,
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

describe('een inwoner van een andere gemeente (anita, Heuvelstad)', () => {
  const auditOp = (gemeente: GemeenteId, objectId: string) =>
    databases
      .voor(gemeente)
      .selectFrom('audit')
      .select(['handeling', 'objecttype', 'object_id', 'gemeente'])
      .where('object_id', '=', objectId)
      .orderBy('id')
      .execute();
  const voorkeurenMet = (gemeente: GemeenteId, adres: string) =>
    databases
      .voor(gemeente)
      .selectFrom('kennisgevingvoorkeur')
      .select(['persoon', 'adres'])
      .where('adres', '=', adres)
      .execute();

  it('ziet het bericht van Kees niet in de lijst en kan het niet openen: 404, geweigerd in Heuvelstad, niets in Vlietdorp', async () => {
    const inVlietdorp = (await auditOp(vlietdorp, bericht)).length;

    const lijst = (await (await vraag('GET', '/portaal/berichten', 'anita')).json()) as {
      id: string;
      melding: string;
    }[];
    expect(lijst.map((b) => b.id)).not.toContain(bericht);
    expect(lijst.map((b) => b.melding)).not.toContain(melding);
    expect((await vraag('GET', `/portaal/berichten/${bericht}`, 'anita')).status).toBe(404);

    expect((await auditOp(heuvelstad, bericht)).map((r) => [r.handeling, r.objecttype, r.gemeente])).toContainEqual([
      'raadplegen geweigerd',
      'bericht',
      'heuvelstad',
    ]);
    expect(await auditOp(vlietdorp, bericht)).toHaveLength(inVlietdorp);
  });

  it('een bericht openen zonder token 401; een consulent 403', async () => {
    expect((await vraag('GET', `/portaal/berichten/${bericht}`)).status).toBe(401);
    expect((await vraag('GET', `/portaal/berichten/${bericht}`, 'fatima')).status).toBe(403);
  });

  it('ziet en wijzigt alleen de eigen kennisgeving in Heuvelstad; de voorkeur van Kees in Vlietdorp blijft', async () => {
    const adresKees = `kees.${randomUUID()}@example.org`;
    const adresAnita = `anita.${randomUUID()}@example.org`;
    expect(
      (await vraag('PUT', '/portaal/kennisgeving', 'kees', { adres: adresKees, wilKennisgeving: true })).status,
    ).toBe(200);
    // Anita meldt eerst, zonder instemming: wie nooit meldde, is nog geen persoon in de gemeente (404).
    const gemeld = await vraag('POST', '/portaal/meldingen', 'anita', {
      hulpvraag: 'Synthetische hulpvraag van Heuvelstad',
      melding: { voor: 'zichzelf' },
    });
    expect(gemeld.status).toBe(201);

    const gelezen = await vraag('GET', '/portaal/kennisgeving', 'anita');
    expect(gelezen.status).toBe(200);
    expect(await gelezen.text()).not.toContain(adresKees);
    const aan = await vraag('PUT', '/portaal/kennisgeving', 'anita', { adres: adresAnita, wilKennisgeving: true });
    expect(aan.status).toBe(200);

    expect(await (await vraag('GET', '/portaal/kennisgeving', 'anita')).json()).toEqual({
      adres: adresAnita,
      wilKennisgeving: true,
      opnieuwInstellen: false,
    });
    expect(await (await vraag('GET', '/portaal/kennisgeving', 'kees')).json()).toEqual({
      adres: adresKees,
      wilKennisgeving: true,
      opnieuwInstellen: false,
    });
    expect(await voorkeurenMet(heuvelstad, adresAnita)).toHaveLength(1);
    expect(await voorkeurenMet(vlietdorp, adresAnita)).toEqual([]);
    expect(await voorkeurenMet(heuvelstad, adresKees)).toEqual([]);

    // Kees en Anita weer afgemeld, zoals de test hierboven Kees achterlaat.
    expect((await vraag('PUT', '/portaal/kennisgeving', 'kees', { wilKennisgeving: false })).status).toBe(200);
    expect((await vraag('PUT', '/portaal/kennisgeving', 'anita', { wilKennisgeving: false })).status).toBe(200);
  });
});
