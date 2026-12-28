import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication, LoggerService } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import type { Schema } from '../database/schema.js';
import { TESTINWONERS, TESTKINDEREN } from '../personen/adapters/testinwoners.js';
import { beheerdatabase, laatGezagsbronZeggen, zetJeugdteam } from '../testhulp/jeugd.testhulp.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';

// Jeugd in het portaal tegen de echte Keycloak en database (job omgeving; R-037 tot en met R-039; ADR-0043). Karolien heeft
// het gezag over Kyona, Karel niet. Herhaalbaar: er kunnen aanvragen van een vorige run staan (LES-0011).
const log: string[] = [];
const vang = (...delen: unknown[]) => void log.push(delen.map(String).join(' '));
const vanger: LoggerService = { log: vang, error: vang, warn: vang, debug: vang, verbose: vang };
const KIND = TESTKINDEREN.kyona.persoonslijst;

let beheer: Kysely<Schema>;
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;

beforeAll(async () => {
  beheer = beheerdatabase('vlietdorp');
  await zetJeugdteam(beheer);
  await laatGezagsbronZeggen(beheer, KIND);
  gebruikers = await meldAan([
    ['vlietdorp', 'karolien'],
    ['vlietdorp', 'karel'],
    ['vlietdorp', 'fatima'],
    ['heuvelstad', 'anita'],
  ]);
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: vanger });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
});

afterAll(async () => {
  await app?.close();
  if (beheer) await laatGezagsbronZeggen(beheer, KIND);
  await beheer?.destroy();
});

async function vraag(pad: string, gebruiker: string, body?: unknown): Promise<{ status: number; body: unknown }> {
  const antwoord = await fetch(`${basis}/portaal/jeugd${pad}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      authorization: `Bearer ${gebruikers[gebruiker]?.token ?? ''}`,
      ...(body !== undefined && { 'content-type': 'application/json' }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  return { status: antwoord.status, body: await antwoord.json() };
}

const aanvraag = (kind: string) => ({
  kind,
  voorziening: 'jeugdhulp-ambulant',
  hulpvraag: 'Synthetische hulpvraag MERKWOORD',
});

describe('jeugdhulp aanvragen in het portaal', () => {
  it('Karolien kiest Kyona, vraagt aan en ziet de aanvraag; Karel, Fatima en Anita krijgen haar niet', async () => {
    const kinderen = await vraag('/kinderen', 'karolien');
    expect(kinderen).toEqual({
      status: 200,
      body: [{ sleutel: expect.any(String), voornaam: 'Kyona', leeftijd: expect.any(Number) }],
    });
    const sleutel = (kinderen.body as { sleutel: string }[])[0]?.sleutel ?? '';
    const ingediend = await vraag('/aanvragen', 'karolien', aanvraag(sleutel));
    expect(ingediend.status).toBe(201);
    const { id } = ingediend.body as { id: string };
    expect(await vraag(`/aanvragen/${id}`, 'karolien')).toMatchObject({ status: 200, body: { id, voornaam: 'Kyona' } });

    const bestaatNiet = await vraag('/aanvragen/JA-bestaat-niet', 'karolien');
    expect(bestaatNiet.status).toBe(404);
    for (const wie of ['karel', 'anita']) {
      expect(await vraag('/kinderen', wie)).toEqual({ status: 200, body: [] });
      expect(await vraag(`/aanvragen/${id}`, wie)).toEqual(bestaatNiet);
      expect(await vraag('/aanvragen', wie, aanvraag(sleutel))).toEqual(bestaatNiet);
    }
    expect((await vraag(`/aanvragen/${id}`, 'fatima')).status).toBe(403);
  });

  it('dezelfde inzending vijf keer tegelijk en daarna nog eens: één aanvraag, met de herhalingen in de audit (GC-206, ADR-0046)', async () => {
    const [kind] = (await vraag('/kinderen', 'karolien')).body as { sleutel: string }[];
    const inzending = randomUUID();
    const body = { ...aanvraag(kind?.sleutel ?? ''), instemmingPortaal: true, inzending };
    const antwoorden = await Promise.all(Array.from({ length: 5 }, () => vraag('/aanvragen', 'karolien', body)));
    antwoorden.push(await vraag('/aanvragen', 'karolien', body));

    for (const antwoord of antwoorden) expect(antwoord).toEqual({ status: 201, body: antwoorden[0]?.body });
    const { id } = antwoorden[0]?.body as { id: string };
    expect(await beheer.selectFrom('jeugdaanvraag').select('id').where('inzending', '=', inzending).execute()).toEqual([
      { id },
    ]);
    expect(await beheer.selectFrom('jeugdbericht').select('id').where('aanvraag', '=', id).execute()).toHaveLength(1);
    const regels = await beheer.selectFrom('audit').select('handeling').where('object_id', '=', id).execute();
    expect(regels.map((r) => r.handeling).sort()).toEqual([
      'aanvragen',
      ...Array<string>(5).fill('aanvragen herhaald'),
    ]);

    expect(await vraag('/aanvragen', 'karolien', { ...body, hulpvraag: 'Synthetisch: iets anders' })).toMatchObject({
      status: 409,
      body: { reden: 'al ontvangen' },
    });
    expect((await vraag('/aanvragen', 'karolien', { ...body, inzending: 'geen-uuid' })).status).toBe(400);
  });

  it('zwijgt de gezagsbron, dan ziet ook Karolien niets', async () => {
    await laatGezagsbronZeggen(beheer, KIND, { antwoord: 'niet bereikbaar', gezagsdragers: [] });
    expect(await vraag('/kinderen', 'karolien')).toEqual({ status: 200, body: [] });
    expect(await vraag('/aanvragen', 'karolien')).toEqual({ status: 200, body: [] });
    await laatGezagsbronZeggen(beheer, KIND);
  });

  it('geen BSN en geen hulpvraag in de log (JG-I9)', () => {
    const alles = log.join('\n');
    for (const geheim of ['MERKWOORD', TESTINWONERS.karolien.bsn, TESTINWONERS.karel.bsn, TESTKINDEREN.kyona.bsn]) {
      expect(alles).not.toContain(geheim);
    }
  });
});
