import 'reflect-metadata';
import { type INestApplication, type LoggerService, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { pasInstellingenToe } from '../../../app-instellingen.js';
import { AuthenticatieModule } from '../../../authenticatie/authenticatie.module.js';
import { leesAuthenticatieConfiguratie } from '../../../authenticatie/configuratie.js';
import {
  AUDIENCE,
  KEYCLOAK_URL,
  maakTestSleutels,
  maakToken,
  type TestSleutels,
} from '../../../authenticatie/sleutels.testhulp.js';
import { TokenControle } from '../../../authenticatie/token-controle.js';
import { parseGemeente } from '../../../gemeente/gemeente.js';
import { Bewaringlezer } from '../../application/bewaring.js';
import { EigenGegevensInzien, GeenGegevensInDeBrp } from '../../application/eigen-gegevens-inzien.js';
import { CorrectieInzien, CorrectieVragen } from '../../application/correctie-vragen.js';
import { DocumentenVoorDeInwoner } from '../../application/documenten-inwoner.js';
import { PersoonlijkPlanIndienen, ZaakGeeindigd } from '../../application/persoonlijk-plan.js';
import { PostvakController } from '../../../berichten/postvak.controller.js';
import { Postvak } from '../../../berichten/postvak.js';
import { Berichten } from '../../application/berichten.js';
import { RaadplegingenBekijken } from '../../../raadplegingen/application/raadplegingen-bekijken.js';
import { RaadplegingenController } from '../../../raadplegingen/raadplegingen.controller.js';
import { EigenVerslagInzien } from '../../application/eigen-verslag-inzien.js';
import { VerslagReageren } from '../../application/verslag-reageren.js';
import { EigenMeldingenBekijken, EigenZaakInzien } from '../../application/eigen-zaak-inzien.js';
import { MeldingIndienen, type Meldinginvoer, NamensEenAnderUit } from '../../application/melding-indienen.js';
import { type Inwoner } from '../../../personen/application/inwoner.js';
import { OngeldigeInvoer } from '../../application/melding-herverdelen.js';
import { InzendingAlOntvangen } from '../../../inzending/inzending.js';
import { OngeldigEmailadres } from '../../../kennisgeving/application/eerste-voorkeur.js';
import { MeldingNietGevonden } from '../../application/melding-inzien.js';
import { BsnNietBevestigd } from '../../../personen/application/koppel-op-bsn.js';
import { PortaalController } from './portaal.controller.js';
import { TESTBSN_A, TESTBSN_B, TESTBSN_ONBEKEND, TESTNUMMER_ZONDER_ELFPROEF } from '../../../testhulp/bsn.testhulp.js';

// De routes van het portaal (ADR-0025) met nep-use-cases: rol, gemeente uit het token, invoer met
// Zod, en geen BSN in een URL, foutantwoord of log. Gereserveerde testnummers zonder persoon (B-031).
const EIGEN_BSN = TESTBSN_A;
const BSN_CLIËNT = TESTBSN_B;
const ONBEKEND_BSN = TESTBSN_ONBEKEND;

const ingediend: { inwoner: Inwoner; invoer: Meldinginvoer }[] = [];
const melden = {
  indienen: async (inwoner: Inwoner, invoer: Meldinginvoer) => {
    if (invoer.melding.voor === 'ander' && inwoner.gemeente === 'heuvelstad') throw new NamensEenAnderUit();
    if (
      invoer.melding.voor === 'ander' &&
      'bsn' in invoer.melding.cliënt &&
      invoer.melding.cliënt.bsn === ONBEKEND_BSN
    ) {
      throw new BsnNietBevestigd();
    }
    if (invoer.melding.voor === 'zichzelf' && invoer.melding.emailadres === 'geen-adres') {
      throw new OngeldigEmailadres();
    }
    ingediend.push({ inwoner, invoer });
    return { id: 'M-1', domein: 'wmo', status: 'nieuw', meldingsdatum: '2026-10-20' };
  },
};
const zaak = {
  inzien: async (_inwoner: Inwoner, id: string) => {
    if (id !== 'M-1') throw new MeldingNietGevonden();
    return {
      id: 'M-1',
      zaaknummer: '2027-000001',
      meldingsdatum: '2026-10-20',
      status: 'nieuw',
      hulpvraag: 'x',
      verslagVerstrekt: false,
      aanvragenMogelijk: { mogelijk: false, reden: null },
    };
  },
};

const verslag = {
  inzien: async (_inwoner: Inwoner, id: string) => {
    if (id !== 'M-1') throw new MeldingNietGevonden();
    return { melding: 'M-1', verslag: 'V-1', versie: 1, verstrektOp: '2026-10-26T09:00:00.000Z', onderwerpen: [] };
  },
};

const reacties: { id: string; invoer: unknown }[] = [];
const reageren = {
  reageren: async (_inwoner: Inwoner, id: string, invoer: unknown) => {
    if (id !== 'M-1') throw new MeldingNietGevonden();
    reacties.push({ id, invoer });
    return { melding: 'M-1', verslag: 'V-1', versie: 1, reactie: invoer };
  },
};

const correcties: { id: string; invoer: unknown }[] = [];
const correctieVragen = {
  vragen: async (_inwoner: Inwoner, id: string, invoer: { tekst?: string }) => {
    if (id !== 'M-1') throw new MeldingNietGevonden();
    if (!invoer.tekst) throw new OngeldigeInvoer('tekst ontbreekt');
    correcties.push({ id, invoer });
    return { melding: 'M-1', verslag: 'V-1', versie: 1, correctieverzoek: 'CV-1', status: 'open' };
  },
};
const correctieInzien = {
  inzien: async (_inwoner: Inwoner, id: string, correctie: string) => {
    if (id !== 'M-1' || correctie !== 'CV-1') throw new MeldingNietGevonden();
    return { id: 'CV-1', melding: 'M-1', versie: 1, tekst: 'x', status: 'open', uitleg: null, nieuweVersie: null };
  },
};

const documenten = {
  lijst: async (_inwoner: Inwoner, id: string) => {
    if (id !== 'M-1') throw new MeldingNietGevonden();
    return [{ id: 'DOC-1', soort: 'offerte', onderwerp: 'traplift', mediatype: 'application/pdf', grootte: 3 }];
  },
  ophalen: async (_inwoner: Inwoner, id: string, document: string) => {
    if (id !== 'M-1' || document !== 'DOC-1') throw new MeldingNietGevonden();
    return { id: 'DOC-1', mediatype: 'application/pdf', inhoud: new TextEncoder().encode('%PDF') };
  },
};

/** Met deze sleutel is al een ander plan ontvangen (ADR-0046). */
const AL_ONTVANGEN = '7a1d5a5e-3c1b-4a37-8f3e-0d6b9f2c4e55';
/** Deze melding is intussen doorgestuurd (R-091 van wmo-aanvraag). */
const DOORGESTUURD = 'M-5';
const plannen: { id: string; grootte: number; inzending?: string | undefined }[] = [];
const plan = {
  indienen: async (_inwoner: Inwoner, id: string, inhoud: Uint8Array, inzending?: string) => {
    if (id === DOORGESTUURD) throw new ZaakGeeindigd('doorgestuurd');
    if (id !== 'M-1') throw new MeldingNietGevonden();
    if (inzending === AL_ONTVANGEN) throw new InzendingAlOntvangen();
    plannen.push({ id, grootte: inhoud.byteLength, inzending });
    return { melding: 'M-1', document: 'DOC-1', ontvangenOp: '2026-12-01T09:00:00.000Z' };
  },
};

const voorkeuren: unknown[] = [];
const berichten = {
  domein: 'wmo',
  kent: async () => false,
  lijst: async () => [
    { id: 'B-M-1', melding: 'M-1', soort: 'ontvangstbevestiging', toegankelijkOp: '2026-11-18T09:00:00.000Z' },
  ],
  inzien: async (_inwoner: Inwoner, id: string) => {
    if (id !== 'B-M-1') throw new MeldingNietGevonden();
    return { id, melding: 'M-1', soort: 'ontvangstbevestiging', inhoud: {}, toegankelijkOp: 'x' };
  },
  voorkeur: async () => ({ adres: null, wilKennisgeving: true, opnieuwInstellen: false }),
  stelIn: async (_inwoner: Inwoner, invoer: { wilKennisgeving?: boolean; adres?: string | null }) => {
    if (invoer.wilKennisgeving === true && !invoer.adres)
      throw new OngeldigeInvoer('een kennisgeving vraagt een e-mailadres');
    voorkeuren.push(invoer);
    return { adres: invoer.adres ?? null, wilKennisgeving: invoer.wilKennisgeving ?? true, opnieuwInstellen: false };
  },
};

const raadplegingen = {
  bekijk: async (inwoner: Inwoner) => {
    gevraagd.push(inwoner);
    return [
      {
        datum: '2026-11-18',
        rol: 'consulent',
        wat: 'bekeken',
        doel: 'het onderzoek naar uw situatie',
        aantal: 2,
        meldingsdatum: '2026-11-02',
      },
    ];
  },
};

const gevraagd: Inwoner[] = [];
const meldingen = {
  bekijk: async (inwoner: Inwoner) => {
    gevraagd.push(inwoner);
    return [
      { id: 'M-1', zaaknummer: '2027-000001', meldingsdatum: '2026-10-20', status: 'nieuw', onderzoekstermijn: {} },
    ];
  },
};
const gegevens = {
  inzien: async (inwoner: Inwoner) => {
    gevraagd.push(inwoner);
    if (inwoner.bsn === ONBEKEND_BSN) throw new GeenGegevensInDeBrp();
    return { voornamen: 'Kees', achternaam: 'de Hoop', herkomst: 'brp' };
  },
};

/** Voor wie elke use case is aangeroepen, met de gemeente uit het token. */
const aanroepen: { naam: string; gemeente: string }[] = [];
const volg = <T extends object>(useCase: T): T =>
  new Proxy(useCase, {
    get: (doel, sleutel) => {
      const waarde = Reflect.get(doel, sleutel) as unknown;
      if (typeof waarde !== 'function') return waarde;
      return (wie: Inwoner | string, ...rest: unknown[]) => {
        aanroepen.push({ naam: String(sleutel), gemeente: typeof wie === 'string' ? wie : wie.gemeente });
        return (waarde as (...alles: unknown[]) => unknown).call(doel, wie, ...rest);
      };
    },
  });

@Module({
  controllers: [PortaalController, PostvakController, RaadplegingenController],
  providers: [
    { provide: MeldingIndienen, useValue: volg(melden) },
    { provide: EigenZaakInzien, useValue: volg(zaak) },
    { provide: EigenMeldingenBekijken, useValue: volg(meldingen) },
    { provide: EigenGegevensInzien, useValue: volg(gegevens) },
    { provide: EigenVerslagInzien, useValue: volg(verslag) },
    { provide: VerslagReageren, useValue: volg(reageren) },
    { provide: CorrectieVragen, useValue: volg(correctieVragen) },
    { provide: CorrectieInzien, useValue: volg(correctieInzien) },
    { provide: DocumentenVoorDeInwoner, useValue: volg(documenten) },
    { provide: PersoonlijkPlanIndienen, useValue: volg(plan) },
    { provide: Berichten, useValue: volg(berichten) },
    { provide: Postvak, useValue: new Postvak(volg(berichten) as unknown as Berichten) },
    { provide: RaadplegingenBekijken, useValue: volg(raadplegingen) },
    // Deze test gaat over de guards en de vorm van de invoer; de bewaring staat in bewaring-bij-het-antwoord.test.ts.
    { provide: Bewaringlezer, useValue: { vanMelding: async () => 'geen categorie' } },
  ],
})
class PortaalTestModule {}

const log: string[] = [];
const vanger: LoggerService = {
  log: (m: unknown) => void log.push(String(m)),
  error: (m: unknown, ...rest: unknown[]) => void log.push([m, ...rest].map(String).join(' ')),
  warn: (m: unknown) => void log.push(String(m)),
  debug: (m: unknown) => void log.push(String(m)),
  verbose: (m: unknown) => void log.push(String(m)),
};

const gemeenten = ['vlietdorp', 'heuvelstad'].map((g) => parseGemeente(g, ['vlietdorp', 'heuvelstad']));
let sleutels: TestSleutels;
let app: INestApplication;
let basis: string;

beforeAll(async () => {
  sleutels = await maakTestSleutels(['vlietdorp', 'heuvelstad']);
  const controle = new TokenControle(
    leesAuthenticatieConfiguratie({ KEYCLOAK_URL, API_AUDIENCE: AUDIENCE }, gemeenten),
    sleutels.bron,
  );
  const module = await Test.createTestingModule({ imports: [AuthenticatieModule, PortaalTestModule] })
    .overrideProvider(TokenControle)
    .useValue(controle)
    .compile();
  app = module.createNestApplication({ logger: vanger });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
});
afterAll(async () => {
  await app.close();
});
beforeEach(() => {
  ingediend.length = 0;
  gevraagd.length = 0;
  reacties.length = 0;
  correcties.length = 0;
  plannen.length = 0;
  log.length = 0;
  voorkeuren.length = 0;
  aanroepen.length = 0;
});

const inwonerToken = (realm = 'vlietdorp', bsn = EIGEN_BSN) =>
  maakToken(sleutels, { realm, rollen: ['inwoner'], sub: 'u-kees', bsn });
const post = async (body: string, token?: string) =>
  fetch(`${basis}/portaal/meldingen`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body,
  });
const reageer = async (id: string, body: string, token?: string) =>
  fetch(`${basis}/portaal/meldingen/${id}/verslag/reactie`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body,
  });
const vraagCorrectie = async (id: string, body: string, token?: string) =>
  fetch(`${basis}/portaal/meldingen/${id}/verslag/correcties`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body,
  });
const stuurPlan = async (id: string, body: string, token?: string) =>
  fetch(`${basis}/portaal/meldingen/${id}/persoonlijk-plan`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body,
  });
const get = async (pad: string, token?: string) =>
  fetch(`${basis}${pad}`, token ? { headers: { authorization: `Bearer ${token}` } } : undefined);
const zetKennisgeving = async (body: string, token?: string) =>
  fetch(`${basis}/portaal/kennisgeving`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body,
  });

describe('routes van het portaal (ADR-0025)', () => {
  const NIEUW = { hulpvraag: 'x', melding: { voor: 'zichzelf' } };
  it.each<[string, string, unknown?]>([
    ['GET', '/portaal/mijn-gegevens'],
    ['GET', '/portaal/meldingen'],
    ['POST', '/portaal/meldingen', NIEUW],
    ['GET', '/portaal/meldingen/M-1'],
    ['GET', '/portaal/meldingen/M-1/verslag'],
    ['POST', '/portaal/meldingen/M-1/verslag/reactie', { versie: 1, verslag: 'akkoord' }],
    ['POST', '/portaal/meldingen/M-1/verslag/correcties', { versie: 1, tekst: 'x' }],
    ['GET', '/portaal/meldingen/M-1/verslag/correcties/CV-1'],
    ['GET', '/portaal/meldingen/M-1/documenten'],
    ['GET', '/portaal/meldingen/M-1/documenten/DOC-1'],
    ['POST', '/portaal/meldingen/M-1/persoonlijk-plan', { inhoud: 'JVBERi0=' }],
    ['GET', '/portaal/raadplegingen'],
    ['GET', '/portaal/kennisgeving'],
    ['PUT', '/portaal/kennisgeving', { adres: null, wilKennisgeving: false }],
    ['GET', '/portaal/berichten'],
    ['GET', '/portaal/berichten/B-M-1'],
  ])('%s %s: altijd de gemeente uit het token, ook als een kop een andere noemt', async (methode, pad, body) => {
    for (const gemeente of ['vlietdorp', 'heuvelstad'] as const) {
      aanroepen.length = 0;
      const antwoord = await fetch(`${basis}${pad}?gemeente=vlietdorp`, {
        method: methode,
        headers: {
          authorization: `Bearer ${await inwonerToken(gemeente)}`,
          'x-gemeente': 'vlietdorp',
          ...(body !== undefined && { 'content-type': 'application/json' }),
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      });

      expect([200, 201]).toContain(antwoord.status);
      expect(aanroepen).not.toEqual([]);
      expect(new Set(aanroepen.map((a) => a.gemeente))).toEqual(new Set([gemeente]));
    }
  });

  it('POST /portaal/meldingen als inwoner: 201, met de gemeente en het BSN uit het token', async () => {
    const antwoord = await post(
      JSON.stringify({ hulpvraag: 'Synthetisch', melding: { voor: 'zichzelf' } }),
      await inwonerToken(),
    );

    expect(antwoord.status).toBe(201);
    expect(await antwoord.json()).toEqual({ id: 'M-1', domein: 'wmo', status: 'nieuw', meldingsdatum: '2026-10-20' });
    expect(ingediend.map((i) => [i.inwoner.gemeente, i.inwoner.bsn, i.inwoner.id])).toEqual([
      ['vlietdorp', EIGEN_BSN, 'u-kees'],
    ]);
  });

  it('de gemeente komt uit het token, niet uit de invoer', async () => {
    await post(
      JSON.stringify({ hulpvraag: 'x', melding: { voor: 'zichzelf' }, gemeente: 'heuvelstad' }),
      await inwonerToken('vlietdorp'),
    );
    // Een onbekend veld wordt geweigerd; er is niets ingediend.
    expect(ingediend).toEqual([]);
    await post(JSON.stringify({ hulpvraag: 'x', melding: { voor: 'zichzelf' } }), await inwonerToken('heuvelstad'));
    expect(ingediend.map((i) => i.inwoner.gemeente)).toEqual(['heuvelstad']);
  });

  it('een e-mailadres bij de melding (R-021): naar de use case; 422 met een vaste reden als de vorm niet klopt', async () => {
    const meld = async (emailadres: string) =>
      post(
        JSON.stringify({
          hulpvraag: 'x',
          instemmingPortaal: true,
          melding: { voor: 'zichzelf', emailadres },
        }),
        await inwonerToken(),
      );

    expect((await meld('kees@example.org')).status).toBe(201);
    expect(ingediend[0]?.invoer.melding).toEqual({ voor: 'zichzelf', emailadres: 'kees@example.org' });
    const geweigerd = await meld('geen-adres');
    expect(geweigerd.status).toBe(422);
    const tekst = await geweigerd.text();
    expect(JSON.parse(tekst)).toMatchObject({ reden: 'geen geldig e-mailadres' });
    expect(tekst + log.join('\n')).not.toContain('geen-adres');
  });

  it('namens een ander met een BSN: het BSN gaat in de body naar de use case', async () => {
    const antwoord = await post(
      JSON.stringify({ hulpvraag: 'x', melding: { voor: 'ander', cliënt: { bsn: BSN_CLIËNT } } }),
      await inwonerToken(),
    );

    expect(antwoord.status).toBe(201);
    expect(ingediend[0]?.invoer.melding).toEqual({ voor: 'ander', cliënt: { bsn: BSN_CLIËNT } });
  });

  it('een BSN dat de BRP niet bevestigt: 422, zonder het BSN in het antwoord of de log', async () => {
    const antwoord = await post(
      JSON.stringify({ hulpvraag: 'x', melding: { voor: 'ander', cliënt: { bsn: ONBEKEND_BSN } } }),
      await inwonerToken(),
    );

    expect(antwoord.status).toBe(422);
    expect(await antwoord.text()).not.toContain(ONBEKEND_BSN);
    expect(log.join('\n')).not.toContain(ONBEKEND_BSN);
  });

  it('namens een ander in een gemeente die dat niet aanzette: 422 met een vaste reden (GC-222)', async () => {
    const antwoord = await post(
      JSON.stringify({ hulpvraag: 'x', melding: { voor: 'ander', cliënt: { bsn: BSN_CLIËNT } } }),
      await inwonerToken('heuvelstad'),
    );

    expect(antwoord.status).toBe(422);
    const tekst = await antwoord.text();
    expect(JSON.parse(tekst)).toMatchObject({ reden: 'melden namens een ander kan niet in deze gemeente' });
    expect(tekst + log.join('\n')).not.toContain(BSN_CLIËNT);
  });

  it.each([
    ['een BSN van acht cijfers', { hulpvraag: 'x', melding: { voor: 'ander', cliënt: { bsn: '22222222' } } }],
    ['geen hulpvraag', { melding: { voor: 'zichzelf' } }],
    ['een onbekend soort melding', { hulpvraag: 'x', melding: { voor: 'buurman' } }],
    [
      'een e-mailadres zonder instemming met berichten',
      { hulpvraag: 'x', melding: { voor: 'zichzelf', emailadres: '22222222@example.org' } },
    ],
    [
      'een e-mailadres bij een melding namens een ander',
      {
        hulpvraag: 'x',
        instemmingPortaal: true,
        melding: { voor: 'ander', cliënt: { bsn: BSN_CLIËNT }, emailadres: '22222222@example.org' },
      },
    ],
  ])('ongeldige invoer (%s): 400 met een vaste melding', async (_omschrijving, body) => {
    const antwoord = await post(JSON.stringify(body), await inwonerToken());

    expect(antwoord.status).toBe(400);
    expect(await antwoord.text()).not.toContain('22222222');
    expect(ingediend).toEqual([]);
  });

  it('een BSN dat de elfproef niet haalt: 400 met een vaste melding, niet naar de use case, niet in antwoord of log', async () => {
    const antwoord = await post(
      JSON.stringify({ hulpvraag: 'x', melding: { voor: 'ander', cliënt: { bsn: TESTNUMMER_ZONDER_ELFPROEF } } }),
      await inwonerToken(),
    );

    expect(antwoord.status).toBe(400);
    const tekst = await antwoord.text();
    expect(JSON.parse(tekst)).toMatchObject({ message: 'Ongeldige melding' });
    expect(tekst).not.toContain(TESTNUMMER_ZONDER_ELFPROEF);
    expect(log.join('\n')).not.toContain(TESTNUMMER_ZONDER_ELFPROEF);
    expect(ingediend).toEqual([]);
  });

  it('een token met een BSN dat de elfproef niet haalt: 401, geen inwoner', async () => {
    const antwoord = await post(
      JSON.stringify({ hulpvraag: 'x', melding: { voor: 'zichzelf' } }),
      await inwonerToken('vlietdorp', TESTNUMMER_ZONDER_ELFPROEF),
    );

    expect(antwoord.status).toBe(401);
    expect(await antwoord.text()).not.toContain(TESTNUMMER_ZONDER_ELFPROEF);
    expect(ingediend).toEqual([]);
  });

  it('kapotte JSON met een BSN erin: 400, en het BSN niet in het antwoord of de log', async () => {
    const antwoord = await post(`{"hulpvraag": "x", "bsn": "${BSN_CLIËNT}"`, await inwonerToken());

    expect(antwoord.status).toBe(400);
    expect(await antwoord.text()).not.toContain(BSN_CLIËNT);
    expect(log.join('\n')).not.toContain(BSN_CLIËNT);
  });

  it('zonder token: 401', async () => {
    expect((await post(JSON.stringify({ hulpvraag: 'x', melding: { voor: 'zichzelf' } }))).status).toBe(401);
    expect((await get('/portaal/meldingen/M-1')).status).toBe(401);
    expect((await get('/portaal/meldingen')).status).toBe(401);
    expect((await get('/portaal/mijn-gegevens')).status).toBe(401);
    expect((await get('/portaal/kennisgeving')).status).toBe(401);
    expect((await get('/portaal/berichten/B-M-1')).status).toBe(401);
    expect((await get('/portaal/raadplegingen')).status).toBe(401);
    expect(gevraagd).toEqual([]);
  });

  it.each([['consulent'], ['teamleider']])('met de rol %s in plaats van inwoner: 403', async (rol) => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: [rol] });

    expect((await post(JSON.stringify({ hulpvraag: 'x', melding: { voor: 'zichzelf' } }), token)).status).toBe(403);
    expect((await get('/portaal/meldingen/M-1', token)).status).toBe(403);
    expect((await get('/portaal/meldingen/M-1/verslag', token)).status).toBe(403);
    expect((await vraagCorrectie('M-1', JSON.stringify({ tekst: 'x' }), token)).status).toBe(403);
    expect((await get('/portaal/meldingen/M-1/verslag/correcties/CV-1', token)).status).toBe(403);
    expect((await get('/portaal/meldingen/M-1/documenten', token)).status).toBe(403);
    expect((await get('/portaal/meldingen/M-1/documenten/DOC-1', token)).status).toBe(403);
    expect((await stuurPlan('M-1', JSON.stringify({ inhoud: 'JVBERi0=' }), token)).status).toBe(403);
    expect((await get('/portaal/berichten', token)).status).toBe(403);
    expect((await get('/portaal/kennisgeving', token)).status).toBe(403);
    expect(
      (await zetKennisgeving(JSON.stringify({ adres: 'kees.dehoop@example.org', wilKennisgeving: true }), token))
        .status,
    ).toBe(403);
    expect((await get('/portaal/berichten/B-M-1', token)).status).toBe(403);
    expect((await get('/portaal/meldingen', token)).status).toBe(403);
    expect((await get('/portaal/mijn-gegevens', token)).status).toBe(403);
    expect((await get('/portaal/raadplegingen', token)).status).toBe(403);
    expect(ingediend).toEqual([]);
    expect(gevraagd).toEqual([]);
    expect(voorkeuren).toEqual([]);
  });

  it('GET /portaal/meldingen/:id: 200 voor de eigen melding, 404 anders, 400 bij een ongeldig ID', async () => {
    const token = await inwonerToken();

    expect((await get('/portaal/meldingen/M-1', token)).status).toBe(200);
    expect((await get('/portaal/meldingen/M-9', token)).status).toBe(404);
    expect((await get('/portaal/meldingen/M_1%27', token)).status).toBe(400);
  });

  it('POST /portaal/meldingen/:id/verslag/reactie: 201, 404, 400 bij een onbekend veld, 401 zonder token (R-015)', async () => {
    const token = await inwonerToken();

    expect((await reageer('M-1', JSON.stringify({ verslag: 'klopt' }), token)).status).toBe(201);
    expect((await reageer('M-9', JSON.stringify({ verslag: 'klopt' }), token)).status).toBe(404);
    expect((await reageer('M-1', JSON.stringify({ verslag: 'klopt', extra: 1 }), token)).status).toBe(400);
    expect((await reageer('M-1', JSON.stringify({ verslag: 'klopt' }))).status).toBe(401);
    expect(reacties).toEqual([{ id: 'M-1', invoer: { verslag: 'klopt' } }]);
  });

  it('POST /portaal/meldingen/:id/verslag/correcties: 201, 404, 422 zonder tekst, 400 bij een onbekend veld, 401 zonder token (R-017)', async () => {
    const token = await inwonerToken();

    expect((await vraagCorrectie('M-1', JSON.stringify({ tekst: 'Ik woon samen.' }), token)).status).toBe(201);
    expect((await vraagCorrectie('M-9', JSON.stringify({ tekst: 'Ik woon samen.' }), token)).status).toBe(404);
    expect((await vraagCorrectie('M-1', JSON.stringify({ tekst: '' }), token)).status).toBe(422);
    expect((await vraagCorrectie('M-1', JSON.stringify({ tekst: 'x', extra: 1 }), token)).status).toBe(400);
    expect((await vraagCorrectie('M-1', JSON.stringify({ tekst: 'x' }))).status).toBe(401);
    expect(correcties).toEqual([{ id: 'M-1', invoer: { tekst: 'Ik woon samen.' } }]);
  });

  it('GET /portaal/meldingen/:id/verslag/correcties/:cv: 200 voor de cliënt, 404 anders, 400 bij een ongeldig ID (GC-061)', async () => {
    const token = await inwonerToken();

    expect((await get('/portaal/meldingen/M-1/verslag/correcties/CV-1', token)).status).toBe(200);
    expect((await get('/portaal/meldingen/M-1/verslag/correcties/CV-9', token)).status).toBe(404);
    expect((await get('/portaal/meldingen/M-1/verslag/correcties/CV_1%27', token)).status).toBe(400);
    expect((await get('/portaal/meldingen/M-1/verslag/correcties/CV-1')).status).toBe(401);
  });

  it('GET /portaal/meldingen/:id/documenten en /:doc: 200, 404, 400 bij een ongeldig ID, 401 zonder token (R-018)', async () => {
    const token = await inwonerToken();

    expect((await get('/portaal/meldingen/M-1/documenten', token)).status).toBe(200);
    expect((await get('/portaal/meldingen/M-9/documenten', token)).status).toBe(404);
    const document = await get('/portaal/meldingen/M-1/documenten/DOC-1', token);
    expect(document.status).toBe(200);
    expect(document.headers.get('content-disposition')).toBe('attachment; filename="document-DOC-1.pdf"');
    expect(document.headers.get('x-content-type-options')).toBe('nosniff');
    expect((await get('/portaal/meldingen/M-1/documenten/DOC-2', token)).status).toBe(404);
    expect((await get('/portaal/meldingen/M-1/documenten/DOC_1%27', token)).status).toBe(400);
    expect((await get('/portaal/meldingen/M-1/documenten')).status).toBe(401);
  });

  it('POST /portaal/meldingen/:id/persoonlijk-plan: 201, 404, 400 bij geen base64 of een onbekend veld, 401 zonder token (R-020)', async () => {
    const token = await inwonerToken();

    expect((await stuurPlan('M-1', JSON.stringify({ inhoud: 'JVBERi0=' }), token)).status).toBe(201);
    expect((await stuurPlan('M-9', JSON.stringify({ inhoud: 'JVBERi0=' }), token)).status).toBe(404);
    expect((await stuurPlan('M-1', JSON.stringify({ inhoud: 'geen base64!' }), token)).status).toBe(400);
    expect((await stuurPlan('M-1', JSON.stringify({ inhoud: 'JVBERi0=', naam: 'plan.pdf' }), token)).status).toBe(400);
    expect((await stuurPlan('M-1', JSON.stringify({ inhoud: 'JVBERi0=' }))).status).toBe(401);
    expect(plannen.at(-1)).toEqual({ id: 'M-1', grootte: 5 });

    // De sleutel van de inzending (ADR-0046): een uuid, en 409 met de reden als er al iets anders mee is ontvangen.
    const metSleutel = (inzending: string) =>
      stuurPlan('M-1', JSON.stringify({ inhoud: 'JVBERi0=', inzending }), token);
    const sleutel = 'b8f0b0f4-6d0f-4c8e-9a55-1c8f0a4f7e21';
    expect((await metSleutel(sleutel)).status).toBe(201);
    expect(plannen.at(-1)).toEqual({ id: 'M-1', grootte: 5, inzending: sleutel });
    expect((await metSleutel('geen-uuid')).status).toBe(400);
    const al = await metSleutel(AL_ONTVANGEN);
    expect(al.status).toBe(409);
    expect(await al.json()).toMatchObject({ reden: 'al ontvangen' });

    const weg = await stuurPlan(DOORGESTUURD, JSON.stringify({ inhoud: 'JVBERi0=' }), token);
    expect(weg.status).toBe(409);
    expect(await weg.json()).toMatchObject({ reden: 'doorgestuurd' });
  });

  it('berichten en kennisgeving: 200, 404, 422, 400 bij een ongeldig ID of veld, 401 zonder token (R-021)', async () => {
    const token = await inwonerToken();
    const zet = (body: string, t?: string) =>
      fetch(`${basis}/portaal/kennisgeving`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) },
        body,
      });

    expect((await get('/portaal/berichten', token)).status).toBe(200);
    expect((await get('/portaal/berichten/B-M-1', token)).status).toBe(200);
    expect((await get('/portaal/berichten/B-M-9', token)).status).toBe(404);
    expect((await get('/portaal/berichten/B_1%27', token)).status).toBe(400);
    expect((await get('/portaal/kennisgeving', token)).status).toBe(200);
    expect((await zet(JSON.stringify({ adres: 'kees.dehoop@example.org', wilKennisgeving: true }), token)).status).toBe(
      200,
    );
    expect((await zet(JSON.stringify({ wilKennisgeving: true }), token)).status).toBe(422);
    expect((await zet(JSON.stringify({ wilKennisgeving: 'ja' }), token)).status).toBe(400);
    expect((await zet(JSON.stringify({ wilKennisgeving: false }))).status).toBe(401);
    expect((await get('/portaal/berichten')).status).toBe(401);
    expect(voorkeuren).toEqual([{ adres: 'kees.dehoop@example.org', wilKennisgeving: true }]);
  });

  it('GET /portaal/meldingen/:id/verslag: 200 voor de cliënt, 404 anders, 400 bij een ongeldig ID (ADR-0028)', async () => {
    const token = await inwonerToken();

    expect((await get('/portaal/meldingen/M-1/verslag', token)).status).toBe(200);
    expect((await get('/portaal/meldingen/M-9/verslag', token)).status).toBe(404);
    expect((await get('/portaal/meldingen/M_1%27/verslag', token)).status).toBe(400);
    expect((await get('/portaal/meldingen/M-1/verslag')).status).toBe(401);
  });

  // Niets met persoonsgegevens in een cache, ook niet op een gedeelde computer (dreigingsmodel verslag I5, VS1).
  // Ook een foutantwoord: ook dat zegt iets over een melding.
  it('Cache-Control: no-store op het verslag, op een foutantwoord en op een document (I5, VS1)', async () => {
    const token = await inwonerToken();
    const antwoorden = {
      verslag: await get('/portaal/meldingen/M-1/verslag', token),
      mijnGegevens: await get('/portaal/mijn-gegevens', token),
      document: await get('/portaal/meldingen/M-1/documenten/DOC-1', token),
      nietGevonden: await get('/portaal/meldingen/M-9/verslag', token),
      ongeldig: await get('/portaal/meldingen/M_1%27/verslag', token),
      zonderToken: await get('/portaal/meldingen/M-1/verslag'),
      onverwerkbaar: await vraagCorrectie('M-1', JSON.stringify({ tekst: '' }), token),
      kapotteJson: await post('{kapot', token),
    };

    expect(Object.fromEntries(Object.entries(antwoorden).map(([naam, a]) => [naam, a.status]))).toEqual({
      verslag: 200,
      mijnGegevens: 200,
      document: 200,
      nietGevonden: 404,
      ongeldig: 400,
      zonderToken: 401,
      onverwerkbaar: 422,
      kapotteJson: 400,
    });
    for (const [naam, a] of Object.entries(antwoorden)) {
      expect([naam, a.headers.get('cache-control')]).toEqual([naam, 'no-store']);
    }
  });

  it('GET /portaal/raadplegingen: 200 met de samenvatting; de inwoner uit het token (R-024)', async () => {
    const token = await inwonerToken();
    gevraagd.length = 0;
    const antwoord = await get('/portaal/raadplegingen', token);
    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    expect(await antwoord.json()).toEqual([
      {
        datum: '2026-11-18',
        rol: 'consulent',
        wat: 'bekeken',
        doel: 'het onderzoek naar uw situatie',
        aantal: 2,
        meldingsdatum: '2026-11-02',
      },
    ]);
    expect(gevraagd).toHaveLength(1);
    expect(gevraagd[0]?.rollen).toContain('inwoner');
  });

  it('GET /portaal/meldingen: 200 met de eigen meldingen; gemeente en BSN uit het token', async () => {
    const antwoord = await get('/portaal/meldingen', await inwonerToken('heuvelstad'));

    expect(antwoord.status).toBe(200);
    expect(((await antwoord.json()) as { id: string }[]).map((m) => m.id)).toEqual(['M-1']);
    expect(gevraagd.map((i) => [i.gemeente, i.bsn, i.id])).toEqual([['heuvelstad', EIGEN_BSN, 'u-kees']]);
  });

  it('GET /portaal/mijn-gegevens: 200 met de gegevens, zonder het BSN in het antwoord of de log', async () => {
    const antwoord = await get('/portaal/mijn-gegevens', await inwonerToken());

    expect(antwoord.status).toBe(200);
    const tekst = await antwoord.text();
    expect(JSON.parse(tekst)).toMatchObject({ voornamen: 'Kees', herkomst: 'brp' });
    expect(tekst + log.join('\n')).not.toContain(EIGEN_BSN);
    expect(gevraagd.map((i) => i.gemeente)).toEqual(['vlietdorp']);
  });

  it('GET /portaal/mijn-gegevens als de BRP het BSN niet kent: 404, zonder het BSN', async () => {
    const antwoord = await get('/portaal/mijn-gegevens', await inwonerToken('vlietdorp', ONBEKEND_BSN));

    expect(antwoord.status).toBe(404);
    expect((await antwoord.text()) + log.join('\n')).not.toContain(ONBEKEND_BSN);
  });
});
