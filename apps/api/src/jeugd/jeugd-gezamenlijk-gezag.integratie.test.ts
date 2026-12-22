import 'reflect-metadata';
import type { INestApplication, LoggerService } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import type { Schema } from '../database/schema.js';
import { TESTINWONERS, TESTKINDEREN } from '../personen/adapters/testinwoners.js';
import { beheerdatabase, laatGezagsbronZeggen, TESTTEAM_JEUGD, zetJeugdteam } from '../testhulp/jeugd.testhulp.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';

// Van portaal tot werkplek en terug, met gezamenlijk gezag, tegen de echte Keycloak, database en objectopslag (job omgeving;
// R-037 tot en met R-042 van jeugd). Edwina en Ewald hebben samen het gezag over Esmee; Edwina vraagt aan. Eigen aanvraag per
// run; het lidmaatschap van het gedeelde Jeugdteam gaat er na afloop alleen af als deze run het maakte (LES-0011).
const log: string[] = [];
const vang = (...delen: unknown[]) => void log.push(delen.map(String).join(' '));
const vanger: LoggerService = { log: vang, error: vang, warn: vang, debug: vang, verbose: vang };
const KIND = TESTKINDEREN.esmee.persoonslijst;
const LEDEN = [
  ['joost', 'jeugdteamleider'],
  ['jasmijn', 'jeugdconsulent'],
] as const;
const PDF = new TextEncoder().encode('%PDF-1.7 synthetisch MERKWOORD');

let beheer: Kysely<Schema>;
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;
let aanvraag: string;
const toegevoegd: string[] = [];

const idVan = (naam: string): string => gebruikers[naam]?.id ?? '';

beforeAll(async () => {
  beheer = beheerdatabase('vlietdorp');
  await zetJeugdteam(beheer);
  await laatGezagsbronZeggen(beheer, KIND);
  gebruikers = await meldAan([
    ['vlietdorp', 'edwina'],
    ['vlietdorp', 'ewald'],
    ['vlietdorp', 'joost'],
    ['vlietdorp', 'jasmijn'],
  ]);
  for (const [naam, rol] of LEDEN) {
    const nieuw = await beheer
      .insertInto('teamlid')
      .values({ team: TESTTEAM_JEUGD, medewerker: idVan(naam), rol })
      .onConflict((c) => c.doNothing())
      .returning('medewerker')
      .executeTakeFirst();
    if (nieuw) toegevoegd.push(nieuw.medewerker);
  }
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: vanger });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
});

afterAll(async () => {
  await app?.close();
  if (beheer) await laatGezagsbronZeggen(beheer, KIND);
  if (toegevoegd.length > 0) {
    await beheer
      .deleteFrom('teamlid')
      .where('team', '=', TESTTEAM_JEUGD)
      .where('medewerker', 'in', toegevoegd)
      .execute();
  }
  await beheer?.destroy();
});

const haal = (methode: string, pad: string, gebruiker: string, body?: unknown): Promise<Response> =>
  fetch(`${basis}${pad}`, {
    method: methode,
    headers: {
      authorization: `Bearer ${gebruikers[gebruiker]?.token ?? ''}`,
      ...(body !== undefined && { 'content-type': 'application/json' }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });

async function vraag(methode: string, pad: string, gebruiker: string, body?: unknown) {
  const antwoord = await haal(methode, pad, gebruiker, body);
  return { status: antwoord.status, body: (await antwoord.json()) as unknown };
}

const zaak = (pad = '') => `/jeugd/aanvragen/${aanvraag}${pad}`;
const eigen = (pad = '') => `/portaal/jeugd/aanvragen/${aanvraag}${pad}`;

describe('jeugdhulp met gezamenlijk gezag, van portaal tot werkplek en terug', () => {
  it('Edwina vraagt aan; Ewald mag dat ook, maar ziet haar aanvraag niet', async () => {
    const kinderen = await vraag('GET', '/portaal/jeugd/kinderen', 'edwina');
    expect(kinderen).toMatchObject({ status: 200, body: [{ voornaam: 'Esmee' }] });
    expect(await vraag('GET', '/portaal/jeugd/kinderen', 'ewald')).toMatchObject({
      status: 200,
      body: [{ voornaam: 'Esmee' }],
    });
    const ingediend = await vraag('POST', '/portaal/jeugd/aanvragen', 'edwina', {
      kind: (kinderen.body as { sleutel: string }[])[0]?.sleutel,
      voorziening: 'jeugdhulp-ambulant',
      hulpvraag: 'Synthetische hulpvraag MERKWOORD',
    });
    expect(ingediend.status).toBe(201);
    aanvraag = (ingediend.body as { id: string }).id;
    expect((await vraag('GET', eigen(), 'edwina')).status).toBe(200);
    expect((await vraag('GET', eigen(), 'ewald')).status).toBe(404);
  });

  it('Jasmijn ziet dat de andere ouder nog moet worden gevraagd, en legt pas na het oppakken iets vast', async () => {
    const toewijzen = { van: null, naar: idVan('jasmijn') };
    expect((await vraag('POST', zaak('/toewijzen'), 'joost', toewijzen)).status).toBe(200);
    const uitkomst = { uitkomst: 'geen bezwaar gebleken', dag: '2026-12-01', manier: 'telefoon' };
    expect(await vraag('POST', zaak('/andere-ouder'), 'jasmijn', uitkomst)).toMatchObject({
      status: 409,
      body: { reden: 'nog niet opgepakt' },
    });
    expect((await vraag('POST', zaak('/oppakken'), 'jasmijn', {})).status).toBe(200);
    expect(await vraag('GET', zaak(), 'jasmijn')).toMatchObject({
      body: {
        gezag: { antwoord: 'gezamenlijk ouderlijk gezag' },
        andereOuder: { nodig: true, houdtTegen: expect.any(String), uitkomsten: [] },
        blokkade: null,
      },
    });
  });

  it('"niet bereikt" geeft een taak, "geen bezwaar gebleken" haalt haar weg; een dag van vóór de aanvraag telt niet', async () => {
    const vandaag = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date());
    const leg = (wie: string, uitkomst: string, dag = vandaag) =>
      vraag('POST', zaak('/andere-ouder'), wie, { uitkomst, dag, manier: 'telefoon' });
    expect((await leg('joost', 'geen bezwaar gebleken')).status).toBe(404);
    expect(await leg('jasmijn', 'geen bezwaar gebleken', '2020-01-01')).toMatchObject({
      status: 422,
      body: { reden: 'dag voor de aanvraag' },
    });
    expect((await leg('jasmijn', 'niet bereikt')).status).toBe(200);
    expect(await vraag('GET', zaak(), 'jasmijn')).toMatchObject({ body: { taken: ['andere ouder'] } });
    expect((await leg('jasmijn', 'geen bezwaar gebleken')).status).toBe(200);
    expect(await vraag('GET', zaak(), 'jasmijn')).toMatchObject({
      body: { andereOuder: { houdtTegen: null, uitkomsten: [{ dag: vandaag }, { dag: vandaag }] }, taken: [] },
    });
  });

  it('een beoordeling blijft in de werkplek; een document ziet Edwina pas na het vrijgeven', async () => {
    const beoordeling = { versie: 0, hulpvraag: 'Synthetisch MERKWOORD' };
    expect(await vraag('PUT', zaak('/beoordeling'), 'jasmijn', beoordeling)).toMatchObject({
      status: 200,
      body: { versie: 1 },
    });
    expect(await vraag('PUT', zaak('/beoordeling'), 'jasmijn', beoordeling)).toMatchObject({
      status: 409,
      body: { reden: 'beoordeling veranderd' },
    });
    expect((await vraag('GET', zaak('/beoordeling'), 'edwina')).status).toBe(403);

    const document = { soort: 'informatie van school', inhoud: Buffer.from(PDF).toString('base64') };
    const bewaard = await vraag('POST', zaak('/documenten'), 'jasmijn', document);
    expect(bewaard.status).toBe(201);
    const { id } = bewaard.body as { id: string };
    expect(await vraag('GET', eigen('/documenten'), 'edwina')).toEqual({ status: 200, body: [] });
    expect((await vraag('GET', eigen(`/documenten/${id}`), 'edwina')).status).toBe(404);

    expect((await vraag('POST', zaak(`/documenten/${id}/vrijgeven`), 'jasmijn', {})).status).toBe(200);
    expect(await vraag('GET', eigen('/documenten'), 'edwina')).toMatchObject({ body: [{ id }] });
    const inhoud = await haal('GET', eigen(`/documenten/${id}`), 'edwina');
    expect(inhoud.headers.get('content-disposition')).toMatch(/^attachment/);
    expect(new Uint8Array(await inhoud.arrayBuffer())).toEqual(PDF);
    expect((await vraag('GET', eigen(`/documenten/${id}`), 'ewald')).status).toBe(404);
  });

  it('een blokkade sluit Edwina meteen af, ook van het document; Ewald houdt zijn eigen toegang (V-J6)', async () => {
    const blokkade = { reden: 'uitspraak nog niet in de bron' };
    expect((await vraag('POST', zaak('/blokkade'), 'jasmijn', blokkade)).status).toBe(200);
    for (const pad of [eigen(), eigen('/documenten')]) expect((await vraag('GET', pad, 'edwina')).status).toBe(404);
    expect(await vraag('GET', '/portaal/jeugd/kinderen', 'edwina')).toEqual({ status: 200, body: [] });
    expect(await vraag('GET', '/portaal/jeugd/kinderen', 'ewald')).toMatchObject({ body: [{ voornaam: 'Esmee' }] });
    expect((await vraag('POST', zaak('/blokkade/opheffen'), 'jasmijn', {})).status).toBe(200);
    expect((await vraag('GET', eigen(), 'edwina')).status).toBe(200);
  });

  it('geen BSN en geen inhoud in de log (JG-I9)', () => {
    const { edwina, ewald } = TESTINWONERS;
    for (const geheim of ['MERKWOORD', edwina.bsn, ewald.bsn, TESTKINDEREN.esmee.bsn]) {
      expect(log.join('\n')).not.toContain(geheim);
    }
  });
});
