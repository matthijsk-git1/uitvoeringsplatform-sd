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

// Verstrekken en het verslag in het portaal tegen de echte Keycloak en database (job omgeving; R-014,
// ADR-0028). Het hele pad: melden in het portaal met en zonder instemming (B-007 art. 2:8), het concept,
// verstrekken, en het verslag voor de cliënt; met de negatieve tests uit security.md. Elke run maakt eigen
// meldingen; personen bestaan per BSN maar één keer en blijven tussen runs bestaan.

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const vlietdorp: GemeenteId = parseGemeente(
  'vlietdorp',
  configuratie.gemeenten.map((g) => g.gemeente),
);
const BSN_SAM = '111111111';

let databases: GemeenteDatabases;
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;
const sub = (gebruiker: string) => gebruikers[gebruiker]?.id ?? '';

/** De meldingen van deze run: van Sam met instemming, van Noor namens Sam, en van Noor zonder instemming. */
const melding = { sam: '', namens: '', noor: '' };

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

async function meld(gebruiker: string, voor: unknown, instemmingPortaal?: boolean): Promise<string> {
  const antwoord = await vraag('POST', '/portaal/meldingen', gebruiker, {
    hulpvraag: 'Synthetische hulpvraag voor het verslag',
    melding: voor,
    ...(instemmingPortaal === undefined ? {} : { instemmingPortaal }),
  });
  expect(antwoord.status).toBe(201);
  return ((await antwoord.json()) as { id: string }).id;
}

const volledig = {
  onderwerpen: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((letter) =>
    letter === 'd'
      ? { letter, nietVanToepassing: { reden: 'Synthetisch: geen mantelzorger' }, herkomst: 'gesprek' }
      : { letter, inhoud: `Synthetisch: onderwerp ${letter}`, herkomst: 'gesprek' },
  ),
};

beforeAll(async () => {
  gebruikers = await meldAan([
    ['vlietdorp', 'sam'],
    ['vlietdorp', 'noor'],
    ['vlietdorp', 'fatima'],
    ['vlietdorp', 'daan'],
  ]);
  databases = new GemeenteDatabases(configuratie);
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();

  melding.sam = await meld('sam', { voor: 'zichzelf' }, true);
  melding.namens = await meld('noor', { voor: 'ander', cliënt: { bsn: BSN_SAM } });
  melding.noor = await meld('noor', { voor: 'zichzelf' });

  // De beheerrol wijst de meldingen aan fatima toe; de verdeelregels doen in het standaardteam niets.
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
      .where('id', 'in', [melding.sam, melding.namens, melding.noor])
      .execute();
  } finally {
    await vd.destroy();
  }
});

afterAll(async () => {
  await app?.close();
  await databases?.onModuleDestroy();
});

const verslagVan = (id: string) => `/meldingen/${id}/verslag`;
const verstrek = (id: string, gebruiker?: string) => vraag('POST', `${verslagVan(id)}/verstrekken`, gebruiker);

describe('verstrekken (R-014, ADR-0028)', () => {
  it('zonder token 401; een inwoner 403; een consulent zonder toewijzing 404', async () => {
    expect((await verstrek(melding.sam)).status).toBe(401);
    expect((await verstrek(melding.sam, 'sam')).status).toBe(403);
    expect((await verstrek(melding.sam, 'daan')).status).toBe(404);
  });

  it('zonder verslag of met een leeg onderwerp: 422; niets verstrekt', async () => {
    expect((await verstrek(melding.sam, 'fatima')).status).toBe(422);
    await vraag('PUT', verslagVan(melding.sam), 'fatima', { onderwerpen: [{ letter: 'a', inhoud: 'Synthetisch' }] });
    const antwoord = await verstrek(melding.sam, 'fatima');
    expect(antwoord.status).toBe(422);
    expect(await antwoord.text()).toContain('onderwerp b, c, d, e, f, g leeg');
  });

  it('een volledig verslag aan Sam, die instemde: 200, één keer; de tweede keer 409', async () => {
    expect((await vraag('PUT', verslagVan(melding.sam), 'fatima', volledig)).status).toBe(200);

    const antwoord = await verstrek(melding.sam, 'fatima');
    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toMatchObject({ versie: 1 });
    expect((await verstrek(melding.sam, 'fatima')).status).toBe(409);

    const detail = (await (await vraag('GET', `/meldingen/${melding.sam}`, 'fatima')).json()) as {
      onderzoek: { uitgevoerdOp: string | null; binnenTermijn: string | null };
    };
    expect(detail.onderzoek.uitgevoerdOp).not.toBeNull();
    expect(detail.onderzoek.binnenTermijn).toBe('ja');
  });

  it('Noor stemde niet in: verstrekken aan Noor weigert met 422 (Awb 2:8)', async () => {
    await vraag('PUT', verslagVan(melding.noor), 'fatima', volledig);
    const antwoord = await verstrek(melding.noor, 'fatima');

    expect(antwoord.status).toBe(422);
    expect(await antwoord.text()).toContain('verstrekken per post is nog niet mogelijk');
  });
});

describe('het verslag in het portaal (R-014, GC-065, GC-066)', () => {
  it('Sam ziet het verstrekte verslag, en in "mijn zaak" een verwijzing', async () => {
    const zaak = (await (await vraag('GET', `/portaal/meldingen/${melding.sam}`, 'sam')).json()) as {
      verslagVerstrekt: boolean;
    };
    expect(zaak.verslagVerstrekt).toBe(true);

    const antwoord = await vraag('GET', `/portaal/meldingen/${melding.sam}/verslag`, 'sam');
    expect(antwoord.status).toBe(200);
    const verslag = (await antwoord.json()) as { versie: number; onderwerpen: { letter: string; stand: string }[] };
    expect(verslag.versie).toBe(1);
    expect(verslag.onderwerpen.map((o) => [o.letter, o.stand])).toContainEqual(['d', 'niet van toepassing']);
  });

  it('Noor deed de melding namens Sam en ziet het verslag niet: 404 met een auditregel op het verslag', async () => {
    await vraag('PUT', verslagVan(melding.namens), 'fatima', volledig);
    expect((await verstrek(melding.namens, 'fatima')).status).toBe(200);

    expect((await vraag('GET', `/portaal/meldingen/${melding.namens}/verslag`, 'noor')).status).toBe(404);
    expect((await vraag('GET', `/portaal/meldingen/${melding.namens}/verslag`, 'sam')).status).toBe(200);
    const regels = await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .innerJoin('verslag', 'verslag.id', 'audit.object_id')
      .select(['audit.handeling', 'audit.objecttype', 'audit.doel'])
      .where('verslag.melding', '=', melding.namens)
      .where('audit.handeling', '=', 'raadplegen geweigerd')
      .execute();
    expect(regels).toEqual([{ handeling: 'raadplegen geweigerd', objecttype: 'verslag', doel: 'eigen zaak volgen' }]);
  });

  it('een concept is nooit zichtbaar in het portaal: 404 voor Noor bij haar eigen melding', async () => {
    expect((await vraag('GET', `/portaal/meldingen/${melding.noor}/verslag`, 'noor')).status).toBe(404);
  });
});

describe('reageren op het verslag (R-015, R-016, GC-057, GC-062)', () => {
  const reactie = (id: string) => `/portaal/meldingen/${id}/verslag/reactie`;

  it('Sam reageert: 201, de laatste reactie staat bij het verslag, en aanvragen is mogelijk', async () => {
    const eerste = await vraag('POST', reactie(melding.sam), 'sam', { verslag: 'klopt' });
    expect(eerste.status).toBe(201);
    const tweede = await vraag('POST', reactie(melding.sam), 'sam', {
      verslag: 'klopt',
      oplossing: 'niet eens',
      aanvraag: 'wil aanvragen',
    });
    expect(tweede.status).toBe(201);

    const verslag = (await (await vraag('GET', `/portaal/meldingen/${melding.sam}/verslag`, 'sam')).json()) as {
      reactie: { oplossing: string; aanvraag: string } | null;
    };
    expect(verslag.reactie).toMatchObject({ oplossing: 'niet eens', aanvraag: 'wil aanvragen' });
    const zaak = (await (await vraag('GET', `/portaal/meldingen/${melding.sam}`, 'sam')).json()) as {
      aanvragenMogelijk: { mogelijk: boolean; reden: string | null };
    };
    expect(zaak.aanvragenMogelijk).toEqual({ mogelijk: true, reden: 'onderzoek uitgevoerd' });
  });

  it('een onbekend antwoord 422; Noor bij de melding namens Sam 404; zonder token 401', async () => {
    expect((await vraag('POST', reactie(melding.sam), 'sam', { verslag: 'misschien' })).status).toBe(422);
    expect((await vraag('POST', reactie(melding.namens), 'noor', { verslag: 'klopt' })).status).toBe(404);
    expect((await vraag('POST', reactie(melding.sam), undefined, { verslag: 'klopt' })).status).toBe(401);
  });

  it('een consulent kan niet reageren: 403', async () => {
    expect((await vraag('POST', reactie(melding.sam), 'fatima', { verslag: 'klopt' })).status).toBe(403);
  });
});
