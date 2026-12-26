import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';

// Het concept van het verslag tegen de echte Keycloak en database (job omgeving; R-012, ADR-0028), met
// de negatieve tests uit security.md: zonder token, verkeerde rol, zonder toewijzing, andere gemeente.
// De melding zet de beheerrol klaar; een achtervoegsel per run houdt de test herhaalbaar.
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-${run}`;

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', toegestaan);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', toegestaan);

let databases: GemeenteDatabases;
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;
const sub = (gebruiker: string) => gebruikers[gebruiker]?.id ?? '';

beforeAll(async () => {
  gebruikers = await meldAan([
    ['vlietdorp', 'fatima'],
    ['vlietdorp', 'daan'],
    ['vlietdorp', 'kees'],
    ['heuvelstad', 'iris'],
  ]);
  databases = new GemeenteDatabases(configuratie);
  const verbinding = configuratie.gemeenten.find((g) => g.gemeente === vlietdorp);
  if (!verbinding) throw new Error('Geen verbinding voor vlietdorp');
  const vd = maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: verbinding.database,
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    vlietdorp,
  );
  try {
    await vd
      .insertInto('melding')
      .values({
        id: id('M-1'),
        meldingsdatum: '2026-09-28',
        toegewezen_aan: sub('fatima'),
        team: 'standaard',
        status: 'in behandeling',
        hulpvraag: 'Synthetisch: hulp bij het huishouden',
      })
      .execute();
  } finally {
    await vd.destroy();
  }

  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
});

afterAll(async () => {
  await app?.close();
  await databases?.onModuleDestroy();
});

const vraag = (pad: string, gebruiker?: string, body?: unknown) =>
  fetch(`${basis}${pad}`, {
    method: body === undefined ? 'GET' : 'PUT',
    headers: {
      ...(gebruiker ? { authorization: `Bearer ${gebruikers[gebruiker]?.token ?? ''}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const pad = () => `/meldingen/${id('M-1')}/verslag`;
/** Alleen de regels over de melding en het verslag van deze run; andere tests schrijven ook regels. */
const auditVan = (gemeente: GemeenteId, actor: string) =>
  databases
    .voor(gemeente)
    .selectFrom('audit')
    .select(['handeling', 'objecttype', 'doel'])
    .where('actor', '=', actor)
    .where((eb) =>
      eb.or([
        eb('object_id', '=', id('M-1')),
        eb('object_id', 'in', eb.selectFrom('verslag').select('id').where('melding', '=', id('M-1'))),
      ]),
    )
    .orderBy('id')
    .execute();

interface Concept {
  cliënt: { naam: string | null; geboortedatum: string | null };
  conceptversie: number | null;
  verslag: string | null;
  onderwerpen: { letter: string; wettekst: string; inhoud: string | null; nietVanToepassingReden: string | null }[];
}

describe('het concept van het verslag (R-012, ADR-0028)', () => {
  it('zonder token 401; een inwoner 403', async () => {
    expect((await vraag(pad())).status).toBe(401);
    expect((await vraag(pad(), 'kees')).status).toBe(403);
  });

  it('een consulent zonder toewijzing: 404, met een auditregel op de melding', async () => {
    expect((await vraag(pad(), 'daan')).status).toBe(404);
    expect((await vraag(pad(), 'daan', { conceptversie: null, onderwerpen: [] })).status).toBe(404);
    const regels = (await auditVan(vlietdorp, sub('daan'))).map((r) => [r.handeling, r.objecttype]);
    expect(regels).toEqual(
      expect.arrayContaining([
        ['raadplegen geweigerd', 'melding'],
        ['verslag bijwerken geweigerd', 'melding'],
      ]),
    );
  });

  it('een consulent van een andere gemeente: 404, de regel in de eigen gemeente', async () => {
    expect((await vraag(pad(), 'iris')).status).toBe(404);
    expect((await auditVan(heuvelstad, sub('iris'))).map((r) => r.handeling)).toContain('raadplegen geweigerd');
  });

  it('een consulent van een andere gemeente werkt het concept bij: 404, geweigerd in Heuvelstad, niets in Vlietdorp', async () => {
    const antwoord = await vraag(pad(), 'iris', {
      conceptversie: null,
      onderwerpen: [{ letter: 'a', inhoud: 'Synthetisch: van iris' }],
    });

    expect(antwoord.status).toBe(404);
    expect((await auditVan(heuvelstad, sub('iris'))).map((r) => [r.handeling, r.objecttype, r.doel])).toContainEqual([
      'verslag bijwerken geweigerd',
      'melding',
      'onderzoek',
    ]);
    expect(await auditVan(vlietdorp, sub('iris'))).toEqual([]);
    const inVlietdorp = await databases
      .voor(vlietdorp)
      .selectFrom('conceptonderwerp')
      .innerJoin('verslag', 'verslag.id', 'conceptonderwerp.verslag')
      .select('conceptonderwerp.inhoud')
      .where('verslag.melding', '=', id('M-1'))
      .where('conceptonderwerp.inhoud', '=', 'Synthetisch: van iris')
      .execute();
    expect(inVlietdorp).toEqual([]);
  });

  it('nog geen verslag: de zeven onderwerpen, leeg, van wie de zaak is, en een auditregel op de melding (R-052)', async () => {
    const antwoord = await vraag(pad(), 'fatima');

    expect(antwoord.status).toBe(200);
    const concept = (await antwoord.json()) as Concept;
    expect(concept.verslag).toBeNull();
    expect(concept.onderwerpen.map((o) => o.letter)).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    // De inwoner van deze melding heeft in de database geen naam: dan staat er null.
    expect(concept.cliënt).toEqual({ naam: null, geboortedatum: null });
    expect(await auditVan(vlietdorp, sub('fatima'))).toEqual([
      { handeling: 'raadplegen', objecttype: 'melding', doel: 'onderzoek' },
    ]);
  });

  it('een invoerfout: 422, geen verslag, een auditregel; een onbekend veld: 400', async () => {
    expect(
      (await vraag(pad(), 'fatima', { conceptversie: null, onderwerpen: [{ letter: 'h', inhoud: 'x' }] })).status,
    ).toBe(422);
    expect((await vraag(pad(), 'fatima', { conceptversie: null, onderwerpen: [], extra: 1 })).status).toBe(400);
    const verslagen = await databases
      .voor(vlietdorp)
      .selectFrom('verslag')
      .select('id')
      .where('melding', '=', id('M-1'))
      .execute();
    expect(verslagen).toEqual([]);
    // De eerste is van het openen hierboven.
    expect((await auditVan(vlietdorp, sub('fatima'))).map((r) => r.handeling)).toEqual([
      'raadplegen',
      'verslag bijwerken geweigerd',
    ]);
  });

  it('fatima werkt het concept bij en leest het terug, met een auditregel per keer', async () => {
    const eerste = await vraag(pad(), 'fatima', {
      conceptversie: null,
      onderwerpen: [
        { letter: 'a', inhoud: 'Synthetisch: woont alleen', herkomst: 'gesprek 2026-10-19' },
        { letter: 'd', nietVanToepassing: { reden: 'Geen mantelzorger' } },
      ],
    });
    expect(eerste.status).toBe(200);
    const tweede = await vraag(pad(), 'fatima', {
      conceptversie: 1,
      onderwerpen: [{ letter: 'b', inhoud: 'Synthetisch' }],
    });
    expect(tweede.status).toBe(200);
    const concept = (await tweede.json()) as Concept;
    expect(concept.conceptversie).toBe(2);

    expect(concept.verslag).not.toBeNull();
    const per = Object.fromEntries(concept.onderwerpen.map((o) => [o.letter, o]));
    expect(per['a']?.inhoud).toBeNull();
    expect(per['b']?.inhoud).toBe('Synthetisch');
    const gelezen = (await (await vraag(pad(), 'fatima')).json()) as Concept;
    expect(gelezen.onderwerpen).toEqual(concept.onderwerpen);
    const rijen = await databases
      .voor(vlietdorp)
      .selectFrom('conceptonderwerp')
      .select('letter')
      .where('verslag', '=', concept.verslag ?? '')
      .execute();
    expect(rijen).toHaveLength(7);
    expect((await auditVan(vlietdorp, sub('fatima'))).map((r) => [r.handeling, r.objecttype, r.doel])).toEqual([
      ['raadplegen', 'melding', 'onderzoek'],
      ['verslag bijwerken geweigerd', 'melding', 'onderzoek'],
      ['verslag bijwerken', 'verslag', 'onderzoek'],
      ['verslag bijwerken', 'verslag', 'onderzoek'],
      ['raadplegen', 'verslag', 'onderzoek'],
    ]);
  });

  it('melding inzien geeft de hulpvraag; het onderzoek is nog niet uitgevoerd', async () => {
    const antwoord = await vraag(`/meldingen/${id('M-1')}`, 'fatima');

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toMatchObject({
      hulpvraag: 'Synthetisch: hulp bij het huishouden',
      onderzoek: { uitgevoerdOp: null, dag: null, binnenTermijn: null },
    });
  });

  // Dreigingsmodel verslag D2, VS4: zeven keer 10.000 tekens van 3 bytes is meer dan 100 kB. Het hele concept
  // komt aan en wordt bewaard. Na de test over het onderzoek: een vol concept is nog geen verstrekt verslag.
  it('een vol concept in tekens van 3 bytes (meer dan 100 kB) wordt bewaard', async () => {
    const vol = {
      conceptversie: 2,
      onderwerpen: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((letter) => ({
        letter,
        inhoud: `Synthetisch ${'€'.repeat(9_988)}`,
        herkomst: '€'.repeat(200),
      })),
    };
    expect(Buffer.byteLength(JSON.stringify(vol))).toBeGreaterThan(100 * 1024);

    const antwoord = await vraag(pad(), 'fatima', vol);

    expect(antwoord.status).toBe(200);
    const gelezen = (await (await vraag(pad(), 'fatima')).json()) as Concept;
    expect(gelezen.onderwerpen.map((o) => [o.letter, o.inhoud])).toEqual(
      vol.onderwerpen.map((o) => [o.letter, o.inhoud]),
    );
  });
});
