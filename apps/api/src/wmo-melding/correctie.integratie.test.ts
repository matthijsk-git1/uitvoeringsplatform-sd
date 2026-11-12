import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';

// Correctie van het verslag tegen de echte Keycloak en database (job omgeving; R-017, ADR-0029). Het hele
// pad: Sam vraagt een correctie, de taak ligt bij de consulent van de melding en gaat mee als de melding
// naar een ander gaat, fatima verwerkt het verzoek tot versie 2, Sam vraagt nog een correctie, fatima neemt
// die niet over en Sam ziet de uitleg; met de negatieve tests uit security.md. Elke run maakt een eigen
// melding.

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const vlietdorp: GemeenteId = parseGemeente(
  'vlietdorp',
  configuratie.gemeenten.map((g) => g.gemeente),
);

let databases: GemeenteDatabases;
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;
let melding = '';
const sub = (gebruiker: string) => gebruikers[gebruiker]?.id ?? '';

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

const verslag = (a: string) => ({
  onderwerpen: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((letter) => ({
    letter,
    inhoud: letter === 'a' ? a : `Synthetisch: onderwerp ${letter}`,
    herkomst: 'gesprek',
  })),
});

/** Wijst de melding als beheerrol toe, zoals herverdelen of overdragen het doet (ADR-0027). */
async function wijsToe(consulent: string): Promise<void> {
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
      .updateTable('melding')
      .set({ toegewezen_aan: sub(consulent) })
      .where('id', '=', melding)
      .execute();
  } finally {
    await vd.destroy();
  }
}

type Detail = {
  taken: { soort: string; status: string; eigenaar: string | null }[];
  onderzoek: { uitgevoerdOp: string };
};
type Concept = {
  versies: { versie: number; status: string; correctieverzoeken: { id: string; status: string; tekst: string }[] }[];
};

const correcties = () => `/portaal/meldingen/${melding}/verslag/correcties`;
const afhandelen = (cv: string, hoe: 'verwerken' | 'niet-overnemen') =>
  `/meldingen/${melding}/verslag/correcties/${cv}/${hoe}`;
const correctieIds: string[] = [];
let eersteVerstrekking = '';

beforeAll(async () => {
  gebruikers = await meldAan([
    ['vlietdorp', 'sam'],
    ['vlietdorp', 'noor'],
    ['vlietdorp', 'fatima'],
    ['vlietdorp', 'daan'],
    ['heuvelstad', 'iris'],
  ]);
  databases = new GemeenteDatabases(configuratie);
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();

  const gemeld = await vraag('POST', '/portaal/meldingen', 'sam', {
    hulpvraag: 'Synthetische hulpvraag voor de correctie',
    melding: { voor: 'zichzelf' },
    instemmingPortaal: true,
  });
  expect(gemeld.status).toBe(201);
  melding = ((await gemeld.json()) as { id: string }).id;
  await wijsToe('fatima');
  expect((await vraag('PUT', `/meldingen/${melding}/verslag`, 'fatima', verslag('woont alleen'))).status).toBe(200);
  const verstrekt = await vraag('POST', `/meldingen/${melding}/verslag/verstrekken`, 'fatima');
  expect(verstrekt.status).toBe(200);
  eersteVerstrekking = ((await verstrekt.json()) as { verstrektOp: string }).verstrektOp;
});

afterAll(async () => {
  await app?.close();
  await databases?.onModuleDestroy();
});

describe('correctie vragen (R-017, GC-058)', () => {
  it('zonder token 401; een consulent 403; Noor is niet de cliënt: 404; een lege tekst 422', async () => {
    expect((await vraag('POST', correcties(), undefined, { tekst: 'x' })).status).toBe(401);
    expect((await vraag('POST', correcties(), 'fatima', { tekst: 'x' })).status).toBe(403);
    expect((await vraag('POST', correcties(), 'noor', { tekst: 'x' })).status).toBe(404);
    expect((await vraag('POST', correcties(), 'sam', { tekst: ' ' })).status).toBe(422);
  });

  it('Sam vraagt een correctie: 201; de taak ligt bij fatima en gaat mee naar daan', async () => {
    const antwoord = await vraag('POST', correcties(), 'sam', { tekst: 'Ik woon niet alleen, ik woon samen.' });
    expect(antwoord.status).toBe(201);
    const gevraagd = (await antwoord.json()) as { correctieverzoek: string; status: string; versie: number };
    expect(gevraagd).toMatchObject({ status: 'open', versie: 1 });
    correctieIds.push(gevraagd.correctieverzoek);

    const bijFatima = (await (await vraag('GET', `/meldingen/${melding}`, 'fatima')).json()) as Detail;
    expect(bijFatima.taken).toEqual([
      expect.objectContaining({ soort: 'correctieverzoek', status: 'open', eigenaar: sub('fatima') }),
    ]);

    await wijsToe('daan');
    const bijDaan = (await (await vraag('GET', `/meldingen/${melding}`, 'daan')).json()) as Detail;
    expect(bijDaan.taken).toEqual([expect.objectContaining({ status: 'open', eigenaar: sub('daan') })]);
    await wijsToe('fatima');
  });
});

describe('verwerken (R-017, GC-059)', () => {
  it('zonder token 401; een inwoner 403; zonder toewijzing 404; een consulent van een andere gemeente 404', async () => {
    const cv = correctieIds[0] ?? '';
    const body = verslag('woont samen');
    expect((await vraag('POST', afhandelen(cv, 'verwerken'), undefined, body)).status).toBe(401);
    expect((await vraag('POST', afhandelen(cv, 'verwerken'), 'sam', body)).status).toBe(403);
    expect((await vraag('POST', afhandelen(cv, 'verwerken'), 'daan', body)).status).toBe(404);
    expect((await vraag('POST', afhandelen(cv, 'verwerken'), 'iris', body)).status).toBe(404);
  });

  it('zonder wijziging 422; met de wijziging 200 en versie 2; een tweede keer 409', async () => {
    const cv = correctieIds[0] ?? '';
    expect((await vraag('POST', afhandelen(cv, 'verwerken'), 'fatima', verslag('woont alleen'))).status).toBe(422);

    const antwoord = await vraag('POST', afhandelen(cv, 'verwerken'), 'fatima', verslag('woont samen'));
    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toMatchObject({ versie: 2, status: 'verwerkt', correctieverzoek: cv });
    expect((await vraag('POST', afhandelen(cv, 'verwerken'), 'fatima', verslag('woont samen'))).status).toBe(409);

    const concept = (await (await vraag('GET', `/meldingen/${melding}/verslag`, 'fatima')).json()) as Concept;
    expect(concept.versies.map((v) => [v.versie, v.status])).toEqual([
      [1, 'vervangen'],
      [2, 'verstrekt'],
    ]);
    expect(concept.versies[0]?.correctieverzoeken.map((c) => c.status)).toEqual(['verwerkt']);
    const detail = (await (await vraag('GET', `/meldingen/${melding}`, 'fatima')).json()) as Detail;
    expect(detail.onderzoek.uitgevoerdOp).toBe(eersteVerstrekking);
    expect(detail.taken.map((t) => [t.status, t.eigenaar])).toEqual([['afgehandeld', sub('fatima')]]);

    const portaal = (await (await vraag('GET', `/portaal/meldingen/${melding}/verslag`, 'sam')).json()) as {
      versie: number;
      onderwerpen: { letter: string; inhoud: string }[];
    };
    expect(portaal.versie).toBe(2);
    expect(portaal.onderwerpen.find((o) => o.letter === 'a')?.inhoud).toBe('woont samen');
  });
});

describe('niet overnemen en inzien (R-017, GC-060, GC-061)', () => {
  it('Sam vraagt opnieuw; zonder uitleg 422; met uitleg 200; Sam ziet de uitleg, met een auditregel', async () => {
    const gevraagd = await vraag('POST', correcties(), 'sam', { tekst: 'Die algemene voorziening past niet bij mij.' });
    expect(gevraagd.status).toBe(201);
    const cv = ((await gevraagd.json()) as { correctieverzoek: string; versie: number }).correctieverzoek;
    const uitleg = 'Synthetisch: een professionele afweging, geen feitelijke fout.';

    expect((await vraag('POST', afhandelen(cv, 'niet-overnemen'), 'fatima', { uitleg: '' })).status).toBe(422);
    expect((await vraag('POST', afhandelen(cv, 'niet-overnemen'), 'daan', { uitleg })).status).toBe(404);
    expect((await vraag('POST', afhandelen(cv, 'niet-overnemen'), 'fatima', { uitleg })).status).toBe(200);
    expect((await vraag('POST', afhandelen(cv, 'niet-overnemen'), 'fatima', { uitleg })).status).toBe(409);

    const pad = `${correcties()}/${cv}`;
    expect((await vraag('GET', pad, 'noor')).status).toBe(404);
    expect((await vraag('GET', pad, 'fatima')).status).toBe(403);
    expect((await vraag('GET', pad)).status).toBe(401);
    const antwoord = await vraag('GET', pad, 'sam');
    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toMatchObject({ id: cv, versie: 2, status: 'niet overgenomen', uitleg });

    const regels = await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .select(['handeling', 'objecttype', 'doel'])
      .where('object_id', '=', cv)
      .orderBy('tijdstip')
      .execute();
    expect(regels).toEqual([
      { handeling: 'correctie afhandelen geweigerd', objecttype: 'correctieverzoek', doel: 'onderzoek' },
      { handeling: 'correctie afhandelen', objecttype: 'correctieverzoek', doel: 'onderzoek' },
      { handeling: 'correctie afhandelen geweigerd', objecttype: 'correctieverzoek', doel: 'onderzoek' },
      { handeling: 'raadplegen geweigerd', objecttype: 'correctieverzoek', doel: 'eigen zaak volgen' },
      { handeling: 'raadplegen', objecttype: 'correctieverzoek', doel: 'eigen zaak volgen' },
    ]);
    expect(
      JSON.stringify(
        await databases.voor(vlietdorp).selectFrom('audit').selectAll().where('object_id', '=', cv).execute(),
      ),
    ).not.toContain('voorziening past');
  });
});
