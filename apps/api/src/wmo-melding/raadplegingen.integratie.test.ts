import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { TESTINWONERS } from '../personen/adapters/testinwoners.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';
import { RaadplegingenOpslag } from './adapters/database/raadplegingen-opslag.js';
import { type Auditspoor, samenvatten } from '../raadplegingen/domain/raadpleging.js';

// Wie zag mijn gegevens (R-024, ADR-0036) tegen de echte Keycloak en database (job omgeving). De afleiding per
// objecttype (melding, verslag, document, persoon, bericht) met echte regels uit de API, en de route met de negatieve
// tests uit security.md. Kees en Marieke zijn gedeeld met andere tests (LES-0011): de toetsen op de samenvatting
// kijken alleen naar de meldingen van deze run, via de adapter; de route alleen naar status, velden en audit.

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', toegestaan);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', toegestaan);
const BSN_KEES: string = TESTINWONERS.kees.bsn;

let databases: GemeenteDatabases;
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;
const sub = (gebruiker: string) => gebruikers[gebruiker]?.id ?? '';
/** De meldingen van deze run: van Kees voor zichzelf, en van Marieke namens Kees. */
const melding = { kees: '', namens: '' };
const persoon = { kees: '', marieke: '' };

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

async function meld(gebruiker: string, voor: unknown): Promise<string> {
  const antwoord = await vraag('POST', '/portaal/meldingen', gebruiker, {
    hulpvraag: 'Synthetische hulpvraag voor wie zag mijn gegevens',
    melding: voor,
    instemmingPortaal: gebruiker === 'kees',
  });
  expect(antwoord.status).toBe(201);
  return ((await antwoord.json()) as { id: string }).id;
}

async function cliëntVan(id: string, rol: string): Promise<string> {
  const rij = await databases
    .voor(vlietdorp)
    .selectFrom('betrokkenheid')
    .select('persoon')
    .where('melding', '=', id)
    .where('rol', '=', rol)
    .executeTakeFirstOrThrow();
  return rij.persoon;
}

/** De sporen van een persoon via de echte adapter, alleen die bij de meldingen van deze run of zonder melding. */
async function sporenVan(gemeente: GemeenteId, wie: string): Promise<Auditspoor[]> {
  return new RaadplegingenOpslag(databases).binnen(gemeente, (opslag) => opslag.sporenVan(wie));
}

const volledig = {
  onderwerpen: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((letter) =>
    letter === 'd'
      ? { letter, nietVanToepassing: { reden: 'Synthetisch: geen mantelzorger' }, herkomst: 'gesprek' }
      : { letter, inhoud: `Synthetisch: onderwerp ${letter}`, herkomst: 'gesprek' },
  ),
};
const pdf = Buffer.from(`%PDF-1.7 synthetische offerte voor wie zag mijn gegevens ${Date.now()}`);

beforeAll(async () => {
  gebruikers = await meldAan([
    ['vlietdorp', 'kees'],
    ['vlietdorp', 'marieke'],
    ['vlietdorp', 'fatima'],
    ['vlietdorp', 'daan'],
    ['heuvelstad', 'anita'],
  ]);
  databases = new GemeenteDatabases(configuratie);
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();

  melding.kees = await meld('kees', { voor: 'zichzelf' });
  melding.namens = await meld('marieke', { voor: 'ander', cliënt: { bsn: BSN_KEES } });
  persoon.kees = await cliëntVan(melding.kees, 'cliënt');
  persoon.marieke = await cliëntVan(melding.namens, 'melder namens');

  // De beheerrol wijst beide meldingen aan fatima toe; de verdeelregels doen in het standaardteam niets.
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
      .set({ toegewezen_aan: sub('fatima') })
      .where('id', 'in', [melding.kees, melding.namens])
      .execute();
  } finally {
    await vd.destroy();
  }

  // Fatima bekijkt de melding van Kees twee keer en die van Marieke één keer; Daan probeert die van Kees (404).
  expect((await vraag('GET', `/meldingen/${melding.kees}`, 'fatima')).status).toBe(200);
  expect((await vraag('GET', `/meldingen/${melding.kees}`, 'fatima')).status).toBe(200);
  expect((await vraag('GET', `/meldingen/${melding.namens}`, 'fatima')).status).toBe(200);
  expect((await vraag('GET', `/meldingen/${melding.kees}`, 'daan')).status).toBe(404);
  // Een document en het verslag bij de melding van Kees.
  const document = await vraag('POST', `/meldingen/${melding.kees}/documenten`, 'fatima', {
    soort: 'offerte',
    herkomst: 'externe partij',
    onderwerp: 'Synthetisch onderwerp dat niet in de lijst mag',
    inhoud: pdf.toString('base64'),
  });
  expect(document.status).toBe(201);
  expect(
    (await vraag('PUT', `/meldingen/${melding.kees}/verslag`, 'fatima', { ...volledig, conceptversie: null })).status,
  ).toBe(200);
  const concept = await databases
    .voor(vlietdorp)
    .selectFrom('verslagconcept')
    .innerJoin('verslag', 'verslag.id', 'verslagconcept.verslag')
    .select('verslagconcept.bijgewerkt')
    .where('verslag.melding', '=', melding.kees)
    .executeTakeFirstOrThrow();
  expect((await vraag('GET', `/meldingen/${melding.kees}/verslag`, 'fatima')).status).toBe(200);
  const verstrekt = await vraag('POST', `/meldingen/${melding.kees}/verslag/verstrekken`, 'fatima', {
    bijgewerkt: new Date(concept.bijgewerkt).toISOString(),
  });
  expect(verstrekt.status).toBe(200);
  // Kees opent zijn berichten: een regel op elk bericht, met hemzelf als actor (eigen, dus niet getoond).
  expect((await vraag('GET', '/portaal/berichten', 'kees')).status).toBe(200);
});

afterAll(async () => {
  await app?.close();
  await databases?.onModuleDestroy();
});

const vandaag = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Amsterdam',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

describe('de afleiding per objecttype (ADR-0036)', () => {
  it('de melding, het verslag en het document van Kees zijn te herleiden, met de juiste rol in de zaak', async () => {
    const sporen = (await sporenVan(vlietdorp, persoon.kees)).filter((s) => s.melding?.id === melding.kees);
    const soorten = new Set(sporen.map((s) => `${s.objecttype}:${s.handeling}`));
    for (const verwacht of [
      'melding:melding indienen',
      'melding:raadplegen',
      'melding:raadplegen geweigerd',
      'document:toevoegen',
      'verslag:verslag bijwerken',
      'verslag:verstrekken',
    ])
      expect(soorten, verwacht).toContain(verwacht);
    expect(sporen.every((s) => s.rolInZaak === 'cliënt')).toBe(true);
    expect(sporen.every((s) => s.melding?.meldingsdatum === vandaag())).toBe(true);
  });

  it('de persoon zelf (koppelen) en de berichten zonder melding komen ook mee', async () => {
    const sporen = await sporenVan(vlietdorp, persoon.kees);
    expect(sporen.some((s) => s.objecttype === 'persoon' && s.actortype === 'systeem')).toBe(true);
    expect(sporen.some((s) => s.objecttype === 'bericht')).toBe(true);
  });

  it('wat Kees ziet bij zijn melding van deze run, per dag samengevat (GC-070, GC-072, GC-073)', async () => {
    const sporen = (await sporenVan(vlietdorp, persoon.kees)).filter((s) => s.melding?.id === melding.kees);
    const regels = samenvatten(sporen, { persoon: persoon.kees, inlog: sub('kees') });
    // Wat de medewerkers deden, zonder weigeringen: bekeken (de zaak twee keer, het verslag) en vastgelegd (document,
    // concept, verstrekken). Geteld uit de sporen zelf, zodat een extra regel van de API de test niet breekt.
    const vanMedewerkers = sporen.filter((s) => s.actortype === 'medewerker' && !s.handeling.endsWith(' geweigerd'));
    const bekeken = vanMedewerkers.filter((s) => s.handeling === 'raadplegen').length;
    const vastgelegd = vanMedewerkers.length - bekeken;
    expect(bekeken).toBeGreaterThanOrEqual(2);
    expect(vastgelegd).toBeGreaterThanOrEqual(3);
    expect(sporen.some((s) => s.handeling === 'raadplegen geweigerd' && s.actor === sub('daan'))).toBe(true);
    expect(regels).toContainEqual({
      datum: vandaag(),
      rol: 'consulent',
      wat: 'bekeken',
      doel: 'het onderzoek naar uw situatie',
      aantal: bekeken,
      meldingsdatum: vandaag(),
    });
    expect(regels).toContainEqual({
      datum: vandaag(),
      rol: 'consulent',
      wat: 'vastgelegd',
      doel: 'het onderzoek naar uw situatie',
      aantal: vastgelegd,
      meldingsdatum: vandaag(),
    });
    // De weigering van Daan telt niet mee (WZ4 A); het eigen melden staat er niet bij (WZ5 A).
    expect(JSON.stringify(regels)).not.toContain('een melding namens u doen');
    expect(JSON.stringify(regels)).not.toContain('Synthetisch');
  });

  it('bij de melding namens ziet Kees het melden door de melder; Marieke ziet de zaak niet (GC-071)', async () => {
    const vanKees = (await sporenVan(vlietdorp, persoon.kees)).filter((s) => s.melding?.id === melding.namens);
    expect(samenvatten(vanKees, { persoon: persoon.kees, inlog: sub('kees') })).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ rol: 'consulent', wat: 'bekeken', aantal: 1 }),
        expect.objectContaining({ rol: 'melder namens', wat: 'vastgelegd', doel: 'een melding namens u doen' }),
      ]),
    );
    const vanMarieke = (await sporenVan(vlietdorp, persoon.marieke)).filter((s) => s.melding?.id === melding.namens);
    expect(vanMarieke.length).toBeGreaterThan(0);
    expect(vanMarieke.every((s) => s.rolInZaak === 'melder namens')).toBe(true);
    expect(samenvatten(vanMarieke, { persoon: persoon.marieke, inlog: sub('marieke') })).toEqual([]);
  });

  it('in Heuvelstad gaat geen regel over de persoon van Kees', async () => {
    expect(await sporenVan(heuvelstad, persoon.kees)).toEqual([]);
  });
});

describe('GET /portaal/raadplegingen (R-024)', () => {
  it('Kees: 200 met alleen de vaste velden, en één auditregel per opvraging', async () => {
    const telRegels = async () =>
      (
        await databases
          .voor(vlietdorp)
          .selectFrom('audit')
          .select('id')
          .where('objecttype', '=', 'raadplegingen')
          .where('object_id', '=', persoon.kees)
          .where('handeling', '=', 'raadplegen')
          .where('doel', '=', 'eigen zaak volgen')
          .where('actor', '=', persoon.kees)
          .execute()
      ).length;
    const ervoor = await telRegels();
    const antwoord = await vraag('GET', '/portaal/raadplegingen', 'kees');
    expect(antwoord.status).toBe(200);
    const lijst = (await antwoord.json()) as Record<string, unknown>[];
    expect(lijst.length).toBeGreaterThan(0);
    // Een verstrekking aan de aanbieder noemt ook de aanbieder (R-031); een andere test kan er een voor Kees maken.
    // Bij bijzondere bijstand hoort de datum van de aanvraag (R-072 van inkomen); ook die kan een andere test maken. Kees heeft geen kind, dus geen jeugdhulp.
    for (const regel of lijst)
      expect(Object.keys(regel).sort()).toEqual([
        ...(regel['wat'] === 'verstrekt' ? ['aanbieder'] : []),
        'aantal',
        ...('bijstandsaanvraagdatum' in regel ? ['bijstandsaanvraagdatum'] : []),
        ...['datum', 'doel', 'meldingsdatum', 'rol', 'wat'],
      ]);
    const tekst = JSON.stringify(lijst);
    for (const verboden of [sub('fatima'), sub('daan'), melding.kees, persoon.kees, BSN_KEES, 'Synthetisch'])
      expect(tekst).not.toContain(verboden);
    expect(await telRegels()).toBe(ervoor + 1);
  });

  it('zonder token 401; een consulent 403; Anita krijgt niets van Kees', async () => {
    expect((await vraag('GET', '/portaal/raadplegingen')).status).toBe(401);
    expect((await vraag('GET', '/portaal/raadplegingen', 'fatima')).status).toBe(403);
    const anita = await vraag('GET', '/portaal/raadplegingen', 'anita');
    expect(anita.status).toBe(200);
    const tekst = JSON.stringify(await anita.json());
    expect(tekst).not.toContain(melding.kees);
    const inHeuvelstad = await databases
      .voor(heuvelstad)
      .selectFrom('audit')
      .select('id')
      .where('object_id', '=', persoon.kees)
      .execute();
    expect(inHeuvelstad).toEqual([]);
  });
});
