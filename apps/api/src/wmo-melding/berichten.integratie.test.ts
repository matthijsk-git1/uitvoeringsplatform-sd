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
    ['heuvelstad', 'lotte'],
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
    expect(bericht).not.toHaveProperty('persoon');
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
      opnieuwInstellen: false,
    });
    expect((await vraag('PUT', '/portaal/kennisgeving', 'sam', { wilKennisgeving: false })).status).toBe(200);
    expect(await (await vraag('GET', '/portaal/kennisgeving', 'sam')).json()).toEqual({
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

describe('een inwoner van een andere gemeente (lotte, Heuvelstad)', () => {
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

  it('ziet het bericht van Sam niet in de lijst en kan het niet openen: 404, geweigerd in Heuvelstad, niets in Vlietdorp', async () => {
    const bericht = `B-${melding}`;
    const inVlietdorp = (await auditOp(vlietdorp, bericht)).length;

    const lijst = (await (await vraag('GET', '/portaal/berichten', 'lotte')).json()) as {
      id: string;
      melding: string;
    }[];
    expect(lijst.map((b) => b.id)).not.toContain(bericht);
    expect(lijst.map((b) => b.melding)).not.toContain(melding);
    expect((await vraag('GET', `/portaal/berichten/${bericht}`, 'lotte')).status).toBe(404);

    expect((await auditOp(heuvelstad, bericht)).map((r) => [r.handeling, r.objecttype, r.gemeente])).toContainEqual([
      'raadplegen geweigerd',
      'bericht',
      'heuvelstad',
    ]);
    expect(await auditOp(vlietdorp, bericht)).toHaveLength(inVlietdorp);
  });

  it('een bericht openen zonder token 401; een consulent 403', async () => {
    expect((await vraag('GET', `/portaal/berichten/B-${melding}`)).status).toBe(401);
    expect((await vraag('GET', `/portaal/berichten/B-${melding}`, 'fatima')).status).toBe(403);
  });

  it('ziet en wijzigt alleen de eigen kennisgeving in Heuvelstad; de voorkeur van Sam in Vlietdorp blijft', async () => {
    const adresSam = `sam.${randomUUID()}@example.org`;
    const adresLotte = `lotte.${randomUUID()}@example.org`;
    expect(
      (await vraag('PUT', '/portaal/kennisgeving', 'sam', { adres: adresSam, wilKennisgeving: true })).status,
    ).toBe(200);
    // Lotte meldt eerst, zonder instemming: wie nooit meldde, is nog geen persoon in de gemeente (404).
    const gemeld = await vraag('POST', '/portaal/meldingen', 'lotte', {
      hulpvraag: 'Synthetische hulpvraag van Heuvelstad',
      melding: { voor: 'zichzelf' },
    });
    expect(gemeld.status).toBe(201);

    const gelezen = await vraag('GET', '/portaal/kennisgeving', 'lotte');
    expect(gelezen.status).toBe(200);
    expect(await gelezen.text()).not.toContain(adresSam);
    const aan = await vraag('PUT', '/portaal/kennisgeving', 'lotte', { adres: adresLotte, wilKennisgeving: true });
    expect(aan.status).toBe(200);

    expect(await (await vraag('GET', '/portaal/kennisgeving', 'lotte')).json()).toEqual({
      adres: adresLotte,
      wilKennisgeving: true,
      opnieuwInstellen: false,
    });
    expect(await (await vraag('GET', '/portaal/kennisgeving', 'sam')).json()).toEqual({
      adres: adresSam,
      wilKennisgeving: true,
      opnieuwInstellen: false,
    });
    expect(await voorkeurenMet(heuvelstad, adresLotte)).toHaveLength(1);
    expect(await voorkeurenMet(vlietdorp, adresLotte)).toEqual([]);
    expect(await voorkeurenMet(heuvelstad, adresSam)).toEqual([]);

    // Sam en Lotte weer afgemeld, zoals de test hierboven Sam achterlaat.
    expect((await vraag('PUT', '/portaal/kennisgeving', 'sam', { wilKennisgeving: false })).status).toBe(200);
    expect((await vraag('PUT', '/portaal/kennisgeving', 'lotte', { wilKennisgeving: false })).status).toBe(200);
  });
});
