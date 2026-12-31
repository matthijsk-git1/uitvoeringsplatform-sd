import 'reflect-metadata';
import { type INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LogModule } from '../../../log/log.module.js';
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
import { alsBrpPersoon, GesimuleerdeBrp } from '../../../personen/adapters/gesimuleerde-brp.js';
import { TESTINWONERS } from '../../../personen/adapters/testinwoners.js';
import { TESTBSN_A } from '../../../testhulp/bsn.testhulp.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { BeschikkingPerPost, BRIEF_VELDEN } from '../../application/beschikking-per-post.js';
import { BeschikkingVoorbereiden } from '../../application/beschikking-voorbereiden.js';
import type { Beschikkingtransacties } from '../../application/beschikkingopslag.js';
import { Besluiten } from '../../application/besluiten.js';
import { GeheugenAanvraagopslag } from '../../application/geheugen-aanvraagopslag.testhulp.js';
import { AANVULBRIEF_VELDEN, AanvraagAanvullen } from '../../application/aanvullen.js';
import { REACTIEBRIEF_VELDEN, ReactieEnUitstel } from '../../application/reactie-en-uitstel.js';
import { ToewijzingBijBekendmaken } from '../../application/toewijzing-bij-bekendmaken.js';
import { BeschikkingVaststellen } from '../../application/vaststellen.js';
import { ToewijzingOpnieuwVersturen } from '../../application/opnieuw-versturen.js';
import { BeschikkingController, BesluitenController, ToewijzingController } from './beschikking.controller.js';

// De routes van de conceptbeschikking en de toets over HTTP (R-028, R-029; ADR-0037), met de echte guards en
// tokencontrole en de opslag in het geheugen. De negatieve gevallen (security.md): zonder token 401; de verkeerde rol
// 404 met een auditregel (routes op de melding, ADR-0020) of 403 met een auditregel (routes op de beschikking,
// ADR-0037 optie 3A); zonder toewijzing 404; een andere gemeente 404. Tegen de echte database:
// beschikking.integratie.test.ts. Synthetische ID's; M-1 ligt bij u-fatima, aanvraag A-1.
const namen = ['vlietdorp', 'heuvelstad'];
const gemeenten = namen.map((g) => parseGemeente(g, namen));
const NU = '2027-02-09T09:00:00.000Z';

const opslag = new GeheugenAanvraagopslag();
// De opslag in het geheugen kent geen gemeente; alleen Vlietdorp heeft de melding. De audit van een andere gemeente
// komt wel in dezelfde lijst, met de gemeente erbij.
const perGemeente: Beschikkingtransacties = {
  binnen: (gemeente, werk) =>
    gemeente === 'vlietdorp'
      ? opslag.binnen(gemeente, werk)
      : new GeheugenAanvraagopslag().binnen(gemeente, (o) =>
          werk({ ...o, schrijfAudit: async (regel) => void opslag.audit.push({ gemeente, regel }) }),
        ),
};

const BRP = new GesimuleerdeBrp({ vlietdorp: { [TESTINWONERS.kees.bsn]: alsBrpPersoon(TESTINWONERS.kees) } });
const FORMAAT = {
  maakToewijzingsbericht: () => '<nagebootst/>',
  leesRetourbericht: () => {
    throw new Error('niet in deze test');
  },
};

@Module({
  controllers: [BeschikkingController, BesluitenController, ToewijzingController],
  providers: [
    {
      provide: BeschikkingVoorbereiden,
      useValue: new BeschikkingVoorbereiden(
        perGemeente,
        () => NU,
        new ToewijzingBijBekendmaken(() => 'TW-1', BRP, FORMAAT),
      ),
    },
    { provide: Besluiten, useValue: new Besluiten(perGemeente, () => NU) },
    {
      provide: BeschikkingVaststellen,
      useValue: new BeschikkingVaststellen(
        perGemeente,
        () => NU,
        () => 'BER-1',
        'proefversie',
        BRP,
        FORMAAT,
      ),
    },
    {
      provide: BeschikkingPerPost,
      useValue: new BeschikkingPerPost(
        perGemeente,
        () => NU,
        () => 'BER-1',
        BRP,
        FORMAAT,
      ),
    },
    {
      provide: AanvraagAanvullen,
      useValue: new AanvraagAanvullen(
        perGemeente,
        () => NU,
        () => 'BER-A',
      ),
    },
    {
      provide: ReactieEnUitstel,
      useValue: new ReactieEnUitstel(
        perGemeente,
        () => NU,
        () => 'BER-3',
      ),
    },
    {
      provide: ToewijzingOpnieuwVersturen,
      useValue: new ToewijzingOpnieuwVersturen(
        perGemeente,
        () => NU,
        () => 'UB-2',
        BRP,
        FORMAAT,
      ),
    },
  ],
})
class TestModule {}

let sleutels: TestSleutels;
let app: INestApplication;
let basis: string;

beforeAll(async () => {
  sleutels = await maakTestSleutels(namen);
  const controle = new TokenControle(
    leesAuthenticatieConfiguratie({ KEYCLOAK_URL, API_AUDIENCE: AUDIENCE }, gemeenten),
    sleutels.bron,
  );
  const module = await Test.createTestingModule({ imports: [LogModule, AuthenticatieModule, TestModule] })
    .overrideProvider(TokenControle)
    .useValue(controle)
    .compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
});

afterAll(async () => {
  await app?.close();
});

beforeEach(() => {
  opslag.audit = [];
  opslag.versies = [];
  opslag.aanbiedingen = [];
  opslag.toetsen = [];
  opslag.beschikkingen = [];
  opslag.verzendingen = [];
  opslag.reactieverzoeken = [];
  opslag.reacties = [];
  opslag.uitstel = [];
  opslag.aanvulverzoeken = [];
  opslag.ontvangsten = [];
  opslag.berichten = [];
  opslag.toewijzingen = [];
  opslag.uitgaand = [];
  opslag.retouren = new Map();
  opslag.retourtaken = [];
  opslag.taakafhandelingen = [];
  opslag.bsns = new Map([['P-1', TESTINWONERS.kees.bsn]]);
  opslag.instemmingen = new Set(['P-1']);
  opslag.cliënten = new Map([['M-1', 'P-1']]);
  verstrek(1);
  opslag.instelling = {
    toets: 'altijd',
    functie: 'teammanager Wmo',
    mandaatbesluit: 'Mandaatbesluit (synthetisch)',
    gemeentecode: '0518',
    voorbereiderMagVaststellen: false,
  };
  opslag.meldingen = [
    {
      id: 'M-1',
      zaaknummer: '2027-000001',
      meldingsdatum: '2027-01-11',
      toegewezenAan: 'u-fatima',
      status: 'in behandeling',
      team: 'T-V1',
      eersteVerstrekking: '2027-02-01T09:00:00.000Z',
    },
  ];
  opslag.aanvragen = [
    {
      id: 'A-1',
      melding: 'M-1',
      voorziening: { id: 'begeleiding', naam: 'begeleiding' },
      aanvraagdatum: kalenderdatum('2027-02-08'),
      weg: 'portaal',
      ontvangenOp: '2027-02-08T09:15:00.000Z',
      geregistreerdOp: null,
      geregistreerdDoor: null,
    },
  ];
});

const vraag = async (methode: string, pad: string, token: string | undefined, body?: unknown) =>
  fetch(`${basis}${pad}`, {
    method: methode,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const token = (sub: string, rollen: string[], realm = 'vlietdorp') => maakToken(sleutels, { realm, rollen, sub });
const fatima = () => token('u-fatima', ['consulent']);
const tara = () => token('u-tara', ['teamleider', 'toetser', 'besluitvormer']);
const inwoner = () => maakToken(sleutels, { realm: 'vlietdorp', rollen: ['inwoner'], sub: 'u-kees', bsn: TESTBSN_A });
const handelingen = () =>
  opslag.audit.map(
    (a) => `${a.gemeente}: ${a.regel.actor} ${a.regel.handeling} ${a.regel.objecttype} ${a.regel.objectId}`,
  );

const CONCEPT = {
  conceptversie: null,
  motivering: 'Synthetische motivering.',
  ingangsdatum: '2027-03-01',
  einddatum: '2027-08-31',
  omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
};

/** De laatst verstrekte versie van het verslag wordt deze (R-014, R-017). */
const verstrek = (versie: number) =>
  opslag.verslagen.set('M-1', { verslag: 'V-1', versie, verstrektOp: NU, onderwerpen: [] });

/** Fatima slaat op en biedt versie 1 aan; de audit begint daarna leeg. */
async function aangeboden() {
  await vraag('PUT', '/meldingen/M-1/beschikking/concept', await fatima(), CONCEPT);
  await vraag('POST', '/meldingen/M-1/beschikking/aanbieden', await fatima(), { versie: 1, verslagversie: 1 });
  opslag.audit = [];
}

const momentenPad = '/meldingen/M-1/beschikking/momenten';

describe('besluitmomenten in het zaakverloop', () => {
  it('geeft alleen de dagen en soorten, tot de Nederlandse peildag, met een eigen auditregel', async () => {
    await aangeboden();
    opslag.toetsen.push({
      aanvraag: 'A-1',
      volgnummer: 1,
      door: 'u-tara',
      op: '2027-02-09T23:01:00Z',
      uitkomst: 'teruggestuurd',
      reden: 'Synthetische reden',
    });
    opslag.aanbiedingen.push({
      aanvraag: 'A-1',
      volgnummer: 2,
      verslagversie: 1,
      inrichting: null,
      aanbod: null,
      door: 'u-fatima',
      op: '2027-02-11T09:00:00Z',
    });
    const antwoord = await vraag('GET', momentenPad + '?peildatum=2027-02-10', await fatima());
    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    expect(await antwoord.json()).toEqual([
      { dag: '2027-02-09', soort: 'aangeboden' },
      { dag: '2027-02-10', soort: 'teruggestuurd' },
    ]);
    expect(opslag.audit.map((a) => a.regel)).toEqual([
      {
        actor: 'u-fatima',
        actortype: 'medewerker',
        doel: 'besluit voorbereiden',
        handeling: 'raadplegen',
        objecttype: 'beschikking',
        objectId: 'A-1',
      },
    ]);
    expect(await (await vraag('GET', momentenPad, await fatima())).json()).toEqual([
      { dag: '2027-02-09', soort: 'aangeboden' },
    ]);
    expect(await (await vraag('GET', momentenPad + '?peildatum=2027-02-11', await fatima())).json()).toHaveLength(3);
  });

  it('zonder aanvraag of voor de aanvraag geen momenten, een ongeldige peildatum geeft 400', async () => {
    expect((await vraag('GET', momentenPad + '?peildatum=2027-02-30', await fatima())).status).toBe(400);
    expect(await (await vraag('GET', momentenPad + '?peildatum=2027-02-07', await fatima())).json()).toEqual([]);
    opslag.aanvragen = [];
    expect(await (await vraag('GET', momentenPad, await fatima())).json()).toEqual([]);
    expect(handelingen()).toEqual([
      'vlietdorp: u-fatima raadplegen melding M-1',
      'vlietdorp: u-fatima raadplegen melding M-1',
    ]);
  });

  it('geeft 503 met één auditregel als de melding bezet is', async () => {
    opslag.bezet.add('M-1');
    try {
      const antwoord = await vraag('GET', momentenPad, await fatima());
      expect(antwoord.status).toBe(503);
      expect(antwoord.headers.get('retry-after')).toBe('2');
      expect(handelingen()).toEqual(['vlietdorp: u-fatima raadplegen bezet melding M-1']);
    } finally {
      opslag.bezet.delete('M-1');
    }
  });

  it('controleert opnieuw de gemeente, rol en toewijzing en audit elke weigering', async () => {
    await aangeboden();
    expect((await vraag('GET', momentenPad, undefined)).status).toBe(401);
    for (const t of [
      await tara(),
      await token('u-daan', ['consulent']),
      await token('u-fatima', ['consulent'], 'heuvelstad'),
    ]) {
      expect((await vraag('GET', momentenPad, t)).status).toBe(404);
    }
    expect(handelingen()).toEqual([
      'vlietdorp: u-tara raadplegen geweigerd melding M-1',
      'vlietdorp: u-daan raadplegen geweigerd melding M-1',
      'heuvelstad: u-fatima raadplegen geweigerd melding M-1',
    ]);
  });
});

describe('de conceptbeschikking voorbereiden over HTTP (R-028)', () => {
  it('GET: de consulent van de melding ziet de aanvraag en de vaste blokken; no-store; een auditregel', async () => {
    const antwoord = await vraag('GET', '/meldingen/M-1/beschikking', await fatima());

    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    expect(await antwoord.json()).toMatchObject({
      aanvraag: { id: 'A-1' },
      stand: null,
      concept: null,
      toets: 'altijd',
    });
    expect(handelingen()).toEqual(['vlietdorp: u-fatima raadplegen beschikking A-1']);
  });

  it('opslaan vereist de bewerkte versie en weigert een verouderde eerste opslag', async () => {
    const pad = '/meldingen/M-1/beschikking/concept';
    const token = await fatima();
    expect((await vraag('PUT', pad, token, {})).status).toBe(400);
    expect((await vraag('PUT', pad, token, CONCEPT)).status).toBe(200);
    const tweede = await vraag('PUT', pad, token, { ...CONCEPT, motivering: 'Synthetische andere inhoud' });
    expect(tweede.status).toBe(409);
    expect(await tweede.json()).toMatchObject({ reden: 'concept veranderd' });
  });

  it('PUT en POST: opslaan en aanbieden; daarna wacht de beschikking op de toets', async () => {
    const opgeslagen = await vraag('PUT', '/meldingen/M-1/beschikking/concept', await fatima(), CONCEPT);
    const aangebodenAntwoord = await vraag('POST', '/meldingen/M-1/beschikking/aanbieden', await fatima(), {
      versie: 1,
      verslagversie: 1,
    });

    expect(opgeslagen.status).toBe(200);
    expect(await opgeslagen.json()).toMatchObject({ stand: 'concept', concept: { versie: 1, ontbreekt: [] } });
    expect(aangebodenAntwoord.status).toBe(200);
    expect(await aangebodenAntwoord.json()).toMatchObject({ stand: 'wacht op toets' });
  });

  it('aanbieden zonder motivering: 422 met reden en wat ontbreekt', async () => {
    await vraag('PUT', '/meldingen/M-1/beschikking/concept', await fatima(), { ...CONCEPT, motivering: null });

    const antwoord = await vraag('POST', '/meldingen/M-1/beschikking/aanbieden', await fatima(), {
      versie: 1,
      verslagversie: 1,
    });

    expect(antwoord.status).toBe(422);
    expect(await antwoord.json()).toMatchObject({ statusCode: 422, reden: 'onvolledig', ontbreekt: ['motivering'] });
  });

  it('een verouderde versie aanbieden: 409 met de reden', async () => {
    await vraag('PUT', '/meldingen/M-1/beschikking/concept', await fatima(), CONCEPT);

    const antwoord = await vraag('POST', '/meldingen/M-1/beschikking/aanbieden', await fatima(), {
      versie: 7,
      verslagversie: 1,
    });

    expect(antwoord.status).toBe(409);
    expect(await antwoord.json()).toMatchObject({ reden: 'concept veranderd' });
  });

  it('een fout in de inhoud: 422 met een auditregel; een onbekend veld of een verkeerd type: 400 zonder', async () => {
    const inhoud = await vraag('PUT', '/meldingen/M-1/beschikking/concept', await fatima(), {
      ...CONCEPT,
      einddatum: '2027-01-01',
    });
    const vorm = await vraag('PUT', '/meldingen/M-1/beschikking/concept', await fatima(), { ...CONCEPT, besluit: 'x' });
    const type = await vraag('PUT', '/meldingen/M-1/beschikking/concept', await fatima(), { ...CONCEPT, omvang: 3 });

    expect(inhoud.status).toBe(422);
    expect(await inhoud.json()).toMatchObject({ reden: 'einddatum voor de ingangsdatum' });
    expect(vorm.status).toBe(400);
    expect(type.status).toBe(400);
    expect(handelingen()).toEqual(['vlietdorp: u-fatima beschikking voorbereiden geweigerd beschikking A-1']);
    expect(opslag.versies).toEqual([]);
  });

  it('GC-160: niet via het berichtenverkeer zonder reden: 422; met een reden: 200 en een eigen auditregel', async () => {
    const zonder = await vraag('PUT', '/meldingen/M-1/beschikking/concept', await fatima(), {
      ...CONCEPT,
      nietViaBerichtenverkeer: true,
    });
    const met = await vraag('PUT', '/meldingen/M-1/beschikking/concept', await fatima(), {
      ...CONCEPT,
      nietViaBerichtenverkeer: true,
      redenNietViaBerichtenverkeer: 'Synthetische reden.',
    });
    const type = await vraag('PUT', '/meldingen/M-1/beschikking/concept', await fatima(), {
      ...CONCEPT,
      nietViaBerichtenverkeer: 'ja',
    });

    expect(zonder.status).toBe(422);
    expect(await zonder.json()).toMatchObject({ reden: 'reden niet via het berichtenverkeer ontbreekt' });
    expect(met.status).toBe(200);
    expect(await met.json()).toMatchObject({
      concept: { versie: 1, redenNietViaBerichtenverkeer: 'Synthetische reden.' },
    });
    expect(type.status).toBe(400);
    expect(handelingen()).toEqual([
      'vlietdorp: u-fatima beschikking voorbereiden geweigerd beschikking A-1',
      'vlietdorp: u-fatima niet via het berichtenverkeer beschikking A-1',
      'vlietdorp: u-fatima beschikking voorbereiden beschikking A-1',
    ]);
  });

  it.each([
    ['een consulent zonder toewijzing', () => token('u-daan', ['consulent']), 'vlietdorp: u-daan'],
    [
      'de toetser en besluitvormer',
      () => token('u-tara', ['teamleider', 'toetser', 'besluitvormer']),
      'vlietdorp: u-tara',
    ],
    [
      'een consulent van Heuvelstad met hetzelfde ID',
      () => token('u-fatima', ['consulent'], 'heuvelstad'),
      'heuvelstad: u-fatima',
    ],
  ])('%s: 404 op elke route, elk met een auditregel, niets geschreven', async (_naam, maak, wie) => {
    const t = await maak();

    expect((await vraag('GET', '/meldingen/M-1/beschikking', t)).status).toBe(404);
    expect((await vraag('PUT', '/meldingen/M-1/beschikking/concept', t, CONCEPT)).status).toBe(404);
    expect(
      (await vraag('POST', '/meldingen/M-1/beschikking/aanbieden', t, { versie: 1, verslagversie: 1 })).status,
    ).toBe(404);

    expect(opslag.versies).toEqual([]);
    expect(handelingen()).toEqual([
      `${wie} raadplegen geweigerd melding M-1`,
      `${wie} beschikking voorbereiden geweigerd melding M-1`,
      `${wie} beschikking voorbereiden geweigerd melding M-1`,
    ]);
  });

  it('een inwoner: 403; zonder token: 401; beide zonder auditregel', async () => {
    expect((await vraag('GET', '/meldingen/M-1/beschikking', await inwoner())).status).toBe(403);
    expect((await vraag('PUT', '/meldingen/M-1/beschikking/concept', await inwoner(), CONCEPT)).status).toBe(403);
    expect((await vraag('GET', '/meldingen/M-1/beschikking', undefined)).status).toBe(401);
    expect((await vraag('PUT', '/meldingen/M-1/beschikking/concept', undefined, CONCEPT)).status).toBe(401);
    expect(
      (await vraag('POST', '/meldingen/M-1/beschikking/aanbieden', undefined, { versie: 1, verslagversie: 1 })).status,
    ).toBe(401);
    expect(handelingen()).toEqual([]);
  });
});

describe('de lijst Besluiten en de toets over HTTP (R-029, PL6)', () => {
  it('GET /besluiten: de toetser ziet wat wacht, zonder inhoud; no-store; een auditregel per zaak', async () => {
    await aangeboden();

    const antwoord = await vraag('GET', '/besluiten', await tara());

    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    expect(await antwoord.json()).toEqual({
      besluiten: [
        {
          aanvraag: 'A-1',
          melding: 'M-1',
          zaaknummer: '2027-000001',
          voorziening: 'begeleiding',
          uitersteDatum: '2027-02-22',
          stand: 'wacht op toets',
        },
      ],
    });
    expect(handelingen()).toEqual(['vlietdorp: u-tara raadplegen beschikking A-1']);
  });

  it('GET /besluiten: een consulent of teamleider zonder de rol 403, een inwoner 403, zonder token 401; geen auditregel', async () => {
    await aangeboden();

    expect((await vraag('GET', '/besluiten', await fatima())).status).toBe(403);
    expect((await vraag('GET', '/besluiten', await token('u-tl', ['teamleider']))).status).toBe(403);
    expect((await vraag('GET', '/besluiten', await inwoner())).status).toBe(403);
    expect((await vraag('GET', '/besluiten', undefined)).status).toBe(401);
    expect(handelingen()).toEqual([]);
  });

  it('GET /besluiten in een andere gemeente: een lege lijst, niets van Vlietdorp', async () => {
    await aangeboden();

    const antwoord = await vraag(
      'GET',
      '/besluiten',
      await token('u-hanna', ['teamleider', 'besluitvormer'], 'heuvelstad'),
    );

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ besluiten: [] });
    expect(handelingen()).toEqual([]);
  });

  it('GET /besluiten/:aanvraag: de toetser ziet de aanvraag en het concept; een auditregel', async () => {
    await aangeboden();

    const antwoord = await vraag('GET', '/besluiten/A-1', await tara());

    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    expect(await antwoord.json()).toMatchObject({
      aanvraag: { id: 'A-1' },
      stand: 'wacht op toets',
      concept: { versie: 1 },
    });
    expect(handelingen()).toEqual(['vlietdorp: u-tara raadplegen beschikking A-1']);
  });

  it('goedkeuren: 200, daarna wacht op vaststellen; een tweede keer 409', async () => {
    await aangeboden();

    const eerste = await vraag('POST', '/besluiten/A-1/goedkeuren', await tara(), { versie: 1, verslagversie: 1 });
    const tweede = await vraag('POST', '/besluiten/A-1/goedkeuren', await tara(), { versie: 1, verslagversie: 1 });

    expect(eerste.status).toBe(200);
    expect(await eerste.json()).toMatchObject({ stand: 'wacht op vaststellen' });
    expect(tweede.status).toBe(409);
    expect(await tweede.json()).toMatchObject({ reden: 'niet in deze stand' });
    expect(opslag.toetsen).toHaveLength(1);
  });

  it('terugsturen zonder reden: 422 met een auditregel; met een reden: 200 en teruggestuurd', async () => {
    await aangeboden();

    const zonder = await vraag('POST', '/besluiten/A-1/terugsturen', await tara(), { versie: 1, verslagversie: 1 });
    const met = await vraag('POST', '/besluiten/A-1/terugsturen', await tara(), {
      versie: 1,
      verslagversie: 1,
      reden: 'Synthetisch',
    });

    expect(zonder.status).toBe(422);
    expect(await zonder.json()).toMatchObject({ reden: 'reden ontbreekt' });
    expect(met.status).toBe(200);
    expect(await met.json()).toMatchObject({ stand: 'teruggestuurd' });
    expect(handelingen()).toEqual([
      'vlietdorp: u-tara terugsturen geweigerd beschikking A-1',
      'vlietdorp: u-tara terugsturen beschikking A-1',
    ]);
  });

  it('de consulent die voorbereidde en ook toetser is: 422 eigen zaak', async () => {
    await aangeboden();

    const antwoord = await vraag(
      'POST',
      '/besluiten/A-1/goedkeuren',
      await token('u-fatima', ['consulent', 'toetser']),
      { versie: 1, verslagversie: 1 },
    );

    expect(antwoord.status).toBe(422);
    expect(await antwoord.json()).toMatchObject({ reden: 'eigen zaak' });
    expect(opslag.toetsen).toEqual([]);
  });

  it('zonder de rol toetser: 403 met een auditregel op elke route van de beschikking, niets geschreven', async () => {
    await aangeboden();
    const t = await fatima();

    expect((await vraag('GET', '/besluiten/A-1', t)).status).toBe(403);
    expect((await vraag('POST', '/besluiten/A-1/goedkeuren', t, { versie: 1, verslagversie: 1 })).status).toBe(403);
    expect(
      (await vraag('POST', '/besluiten/A-1/terugsturen', t, { versie: 1, verslagversie: 1, reden: 'x' })).status,
    ).toBe(403);

    expect(opslag.toetsen).toEqual([]);
    expect(handelingen()).toEqual([
      'vlietdorp: u-fatima raadplegen geweigerd beschikking A-1',
      'vlietdorp: u-fatima toetsen geweigerd beschikking A-1',
      'vlietdorp: u-fatima terugsturen geweigerd beschikking A-1',
    ]);
  });

  it('een toetser van Heuvelstad: 404 met een auditregel in Heuvelstad, niets in Vlietdorp', async () => {
    await aangeboden();
    const t = await token('u-x', ['toetser'], 'heuvelstad');

    expect((await vraag('GET', '/besluiten/A-1', t)).status).toBe(404);
    expect((await vraag('POST', '/besluiten/A-1/goedkeuren', t, { versie: 1, verslagversie: 1 })).status).toBe(404);
    const terug = { versie: 1, verslagversie: 1, reden: 'Synthetische reden' };
    expect((await vraag('POST', '/besluiten/A-1/terugsturen', t, terug)).status).toBe(404);

    expect(opslag.toetsen).toEqual([]);
    expect(handelingen()).toEqual([
      'heuvelstad: u-x raadplegen geweigerd beschikking A-1',
      'heuvelstad: u-x toetsen geweigerd beschikking A-1',
      'heuvelstad: u-x terugsturen geweigerd beschikking A-1',
    ]);
  });

  it('een inwoner: 403; zonder token: 401; een ongeldig ID of een onbekend veld: 400; alle zonder auditregel', async () => {
    await aangeboden();

    expect((await vraag('GET', '/besluiten/A-1', await inwoner())).status).toBe(403);
    expect(
      (await vraag('POST', '/besluiten/A-1/goedkeuren', await inwoner(), { versie: 1, verslagversie: 1 })).status,
    ).toBe(403);
    expect((await vraag('GET', '/besluiten/A-1', undefined)).status).toBe(401);
    expect((await vraag('POST', '/besluiten/A-1/goedkeuren', undefined, { versie: 1, verslagversie: 1 })).status).toBe(
      401,
    );
    expect((await vraag('POST', '/besluiten/A-1/terugsturen', undefined, { versie: 1, verslagversie: 1 })).status).toBe(
      401,
    );
    expect((await vraag('GET', '/besluiten/A%201', await tara())).status).toBe(400);
    expect(
      (await vraag('POST', '/besluiten/A-1/goedkeuren', await tara(), { versie: 1, verslagversie: 1, reden: 'x' }))
        .status,
    ).toBe(400);
    expect((await vraag('POST', '/besluiten/A-1/goedkeuren', await tara(), { versie: 'een' })).status).toBe(400);
    expect(handelingen()).toEqual([]);
  });
});

describe('vaststellen en bekendmaken over HTTP (R-030)', () => {
  const hanna = () => token('u-hanna', ['teamleider', 'besluitvormer']);

  /** Aangeboden en door Tara goedgekeurd; de audit begint daarna leeg. */
  async function goedgekeurd() {
    await aangeboden();
    await vraag('POST', '/besluiten/A-1/goedkeuren', await tara(), { versie: 1, verslagversie: 1 });
    opslag.audit = [];
  }

  it('toont één gezamenlijke mijlpaal voor vaststellen en bekendmaken', async () => {
    await goedgekeurd();
    expect(
      (await vraag('POST', '/besluiten/A-1/vaststellen', await hanna(), { versie: 1, verslagversie: 1 })).status,
    ).toBe(200);
    expect(await (await vraag('GET', momentenPad, await fatima())).json()).toEqual([
      { dag: '2027-02-09', soort: 'aangeboden' },
      { dag: '2027-02-09', soort: 'goedgekeurd' },
      { dag: '2027-02-09', soort: 'bekendgemaakt' },
    ]);
  });

  it('de besluitvormer stelt vast: 200 met vaste velden zonder tekst; no-store; bericht, afgerond en één auditregel', async () => {
    await goedgekeurd();

    const antwoord = await vraag('POST', '/besluiten/A-1/vaststellen', await hanna(), { versie: 1, verslagversie: 1 });

    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    expect(await antwoord.json()).toEqual({
      aanvraag: 'A-1',
      melding: 'M-1',
      zaaknummer: '2027-000001',
      stand: 'bekendgemaakt',
      dagtekening: '2027-02-09',
      bekendgemaaktOp: NU,
      uitersteDatum: '2027-02-22',
      binnenBeslistermijn: true,
    });
    expect(opslag.berichten.map((b) => `${b.soort} voor ${b.persoon}`)).toEqual(['beschikking voor P-1']);
    expect(opslag.meldingen.map((m) => m.status)).toEqual(['afgerond']);
    // De systeemactor schrijft de regel van de toewijzing (R-031); het antwoord noemt de toewijzing niet.
    expect(handelingen()).toEqual([
      'vlietdorp: u-hanna vaststellen en bekendmaken beschikking A-1',
      'vlietdorp: ketenverzender toewijzen toewijzing BER-1',
    ]);
    expect(opslag.toewijzingen).toHaveLength(1);
    expect(opslag.uitgaand.map((u) => u.soort)).toEqual(['WMO301']);
  });

  it('een tweede keer: 409 al bekendgemaakt; een verouderde versie: 409 concept veranderd', async () => {
    await goedgekeurd();
    const verouderd = await vraag('POST', '/besluiten/A-1/vaststellen', await hanna(), { versie: 2, verslagversie: 1 });
    expect(verouderd.status).toBe(409);
    expect(await verouderd.json()).toMatchObject({ reden: 'concept veranderd' });

    expect(
      (await vraag('POST', '/besluiten/A-1/vaststellen', await hanna(), { versie: 1, verslagversie: 1 })).status,
    ).toBe(200);
    const tweede = await vraag('POST', '/besluiten/A-1/vaststellen', await hanna(), { versie: 1, verslagversie: 1 });
    expect(tweede.status).toBe(409);
    expect(await tweede.json()).toMatchObject({ reden: 'al bekendgemaakt' });
    expect(opslag.beschikkingen).toHaveLength(1);
  });

  it('GC-192 over HTTP: na een nieuwe versie van het verslag 409 `verslag veranderd`, 404 bij openen, niet in de lijst', async () => {
    await goedgekeurd();
    verstrek(2);
    opslag.audit = [];

    const oudScherm = await vraag('POST', '/besluiten/A-1/vaststellen', await hanna(), { versie: 1, verslagversie: 1 });
    expect(oudScherm.status).toBe(409);
    expect(await oudScherm.json()).toEqual(expect.objectContaining({ statusCode: 409, reden: 'verslag veranderd' }));
    expect(handelingen()).toEqual(['vlietdorp: u-hanna vaststellen en bekendmaken geweigerd beschikking A-1']);
    expect(opslag.beschikkingen).toEqual([]);

    expect((await vraag('GET', '/besluiten/A-1', await hanna())).status).toBe(404);
    expect(await (await vraag('GET', '/besluiten', await hanna())).json()).toEqual({ besluiten: [] });
    expect(await (await vraag('GET', '/meldingen/M-1/beschikking', await fatima())).json()).toMatchObject({
      stand: 'aanbieding vervallen',
    });

    const opnieuw = { versie: 1, verslagversie: 2 };
    const aanbieden = await vraag('POST', '/meldingen/M-1/beschikking/aanbieden', await fatima(), opnieuw);
    expect(aanbieden.status).toBe(200);
    expect(await aanbieden.json()).toMatchObject({ stand: 'wacht op toets', concept: { versie: 2 } });
  });

  it('zonder `verslagversie` 409 met een auditregel; een waarde die geen versie kan zijn 400', async () => {
    await goedgekeurd();
    opslag.audit = [];

    const zonder = await vraag('POST', '/besluiten/A-1/vaststellen', await hanna(), { versie: 1 });
    expect(zonder.status).toBe(409);
    expect(await zonder.json()).toMatchObject({ reden: 'verslag veranderd' });
    expect(handelingen()).toEqual(['vlietdorp: u-hanna vaststellen en bekendmaken geweigerd beschikking A-1']);

    for (const verslagversie of [0, -1, 1.5, '1']) {
      const fout = await vraag('POST', '/besluiten/A-1/vaststellen', await hanna(), { versie: 1, verslagversie });
      expect(fout.status).toBe(400);
    }
    expect(opslag.beschikkingen).toEqual([]);
  });

  it('zonder goedkeuring in een gemeente die toetst: 422 toets ontbreekt, met een auditregel', async () => {
    await aangeboden();

    const antwoord = await vraag('POST', '/besluiten/A-1/vaststellen', await hanna(), { versie: 1, verslagversie: 1 });

    expect(antwoord.status).toBe(422);
    expect(await antwoord.json()).toMatchObject({ reden: 'toets ontbreekt' });
    expect(opslag.beschikkingen).toEqual([]);
    expect(handelingen()).toEqual(['vlietdorp: u-hanna vaststellen en bekendmaken geweigerd beschikking A-1']);
  });

  it('zonder de rol besluitvormer (consulent, toetser): 403 met een auditregel, niets geschreven', async () => {
    await goedgekeurd();

    expect(
      (await vraag('POST', '/besluiten/A-1/vaststellen', await fatima(), { versie: 1, verslagversie: 1 })).status,
    ).toBe(403);
    expect(
      (
        await vraag('POST', '/besluiten/A-1/vaststellen', await token('u-t', ['toetser']), {
          versie: 1,
          verslagversie: 1,
        })
      ).status,
    ).toBe(403);

    expect(opslag.beschikkingen).toEqual([]);
    expect(handelingen()).toEqual([
      'vlietdorp: u-fatima vaststellen en bekendmaken geweigerd beschikking A-1',
      'vlietdorp: u-t vaststellen en bekendmaken geweigerd beschikking A-1',
    ]);
  });

  it('een besluitvormer van Heuvelstad: 404 met een auditregel in Heuvelstad, niets in Vlietdorp', async () => {
    await goedgekeurd();

    const antwoord = await vraag(
      'POST',
      '/besluiten/A-1/vaststellen',
      await token('u-h', ['besluitvormer'], 'heuvelstad'),
      { versie: 1, verslagversie: 1 },
    );

    expect(antwoord.status).toBe(404);
    expect(opslag.beschikkingen).toEqual([]);
    expect(handelingen()).toEqual(['heuvelstad: u-h vaststellen en bekendmaken geweigerd beschikking A-1']);
  });

  it('een inwoner: 403; zonder token: 401; een ongeldig ID of een onbekend veld: 400; alle zonder auditregel', async () => {
    await goedgekeurd();

    expect(
      (await vraag('POST', '/besluiten/A-1/vaststellen', await inwoner(), { versie: 1, verslagversie: 1 })).status,
    ).toBe(403);
    expect((await vraag('POST', '/besluiten/A-1/vaststellen', undefined, { versie: 1, verslagversie: 1 })).status).toBe(
      401,
    );
    expect(
      (await vraag('POST', '/besluiten/A%201/vaststellen', await hanna(), { versie: 1, verslagversie: 1 })).status,
    ).toBe(400);
    expect((await vraag('POST', '/besluiten/A-1/vaststellen', await hanna(), { versie: 1, door: 'x' })).status).toBe(
      400,
    );
    expect(opslag.beschikkingen).toEqual([]);
    expect(handelingen()).toEqual([]);
  });
});

describe('opnieuw versturen over HTTP (R-033)', () => {
  const PAD = '/meldingen/M-1/taken/TAAK-1/opnieuw-versturen';

  /** De beschikking is bekendgemaakt, bericht UB-1 is afgekeurd en er is een open taak TAAK-1 bij M-1. */
  beforeEach(() => {
    opslag.meldingen = opslag.meldingen.map((m) => ({ ...m, status: 'afgerond' }));
    opslag.toewijzingen = [
      {
        id: 'TW-1',
        aanvraag: 'A-1',
        melding: 'M-1',
        toewijzingsnummer: 7,
        aanbieder: 'aanbieder-vlietdorp',
        categorie: '02',
        code: 'VB01',
        toegewezenOp: '2027-02-08T10:00:00.000Z',
        ingangsdatum: kalenderdatum('2027-03-01'),
        einddatum: kalenderdatum('2027-08-31'),
        omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
        redenNietViaBerichtenverkeer: null,
      },
    ];
    opslag.uitgaand = [
      {
        id: 'UB-1',
        toewijzing: 'TW-1',
        soort: 'WMO301',
        identificatie: '41',
        dagtekening: kalenderdatum('2027-02-08'),
        aanleiding: 'bekendmaking',
        inhoud: '<nagebootst/>',
        gemaaktOp: '2027-02-08T10:00:00.000Z',
      },
    ];
    opslag.laatsteBerichtidentificatie = 41;
    opslag.retouren = new Map([['UB-1', 'afgekeurd']]);
    opslag.retourtaken = [{ id: 'TAAK-1', melding: 'M-1', uitgaandBericht: 'UB-1' }];
  });

  it('de consulent van de melding: 200 met vaste velden; no-store; een nieuw bericht, de taak afgehandeld, één auditregel', async () => {
    const antwoord = await vraag('POST', PAD, await fatima());

    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    expect(await antwoord.json()).toEqual({ taak: 'TAAK-1', status: 'afgehandeld', opnieuwVerstuurd: true });
    expect(opslag.uitgaand.map((u) => [u.id, u.identificatie, u.aanleiding])).toEqual([
      ['UB-1', '41', 'bekendmaking'],
      ['UB-2', '42', 'opnieuw versturen'],
    ]);
    expect(opslag.taakafhandelingen).toEqual([{ taak: 'TAAK-1', door: 'u-fatima', tijdstip: NU }]);
    expect(handelingen()).toEqual(['vlietdorp: u-fatima opnieuw versturen toewijzing TW-1']);
  });

  it('een tweede keer: 409 met de reden en een auditregel; geen derde bericht', async () => {
    await vraag('POST', PAD, await fatima());
    opslag.audit = [];

    const antwoord = await vraag('POST', PAD, await fatima());

    expect(antwoord.status).toBe(409);
    expect(await antwoord.json()).toMatchObject({ reden: 'taak al afgehandeld' });
    expect(opslag.uitgaand).toHaveLength(2);
    expect(handelingen()).toEqual(['vlietdorp: u-fatima opnieuw versturen geweigerd toewijzing TW-1']);
  });

  it('de cliënt heeft geen BSN: 422 met de reden; de taak blijft open', async () => {
    opslag.bsns = new Map();

    const antwoord = await vraag('POST', PAD, await fatima());

    expect(antwoord.status).toBe(422);
    expect(await antwoord.json()).toMatchObject({ reden: 'cliënt zonder BSN' });
    expect(opslag.taakafhandelingen).toEqual([]);
  });

  it('zonder toewijzing van de melding, zonder de rol consulent, en een onbekende taak: 404 met een auditregel, niets geschreven', async () => {
    expect((await vraag('POST', PAD, await token('u-daan', ['consulent']))).status).toBe(404);
    expect((await vraag('POST', PAD, await tara())).status).toBe(404);
    expect((await vraag('POST', '/meldingen/M-1/taken/TAAK-404/opnieuw-versturen', await fatima())).status).toBe(404);

    expect(opslag.uitgaand).toHaveLength(1);
    expect(opslag.taakafhandelingen).toEqual([]);
    expect(handelingen()).toEqual([
      'vlietdorp: u-daan opnieuw versturen geweigerd melding M-1',
      'vlietdorp: u-tara opnieuw versturen geweigerd melding M-1',
      'vlietdorp: u-fatima opnieuw versturen geweigerd melding M-1',
    ]);
  });

  it('een consulent van Heuvelstad: 404 met een auditregel in Heuvelstad, niets in Vlietdorp', async () => {
    expect((await vraag('POST', PAD, await token('u-fatima', ['consulent'], 'heuvelstad'))).status).toBe(404);

    expect(opslag.uitgaand).toHaveLength(1);
    expect(handelingen()).toEqual(['heuvelstad: u-fatima opnieuw versturen geweigerd melding M-1']);
  });

  it('een inwoner: 403; zonder token: 401; een ongeldig ID: 400; alle zonder auditregel', async () => {
    expect((await vraag('POST', PAD, await inwoner())).status).toBe(403);
    expect((await vraag('POST', PAD, undefined)).status).toBe(401);
    expect((await vraag('POST', '/meldingen/M-1/taken/a%20b/opnieuw-versturen', await fatima())).status).toBe(400);
    expect(opslag.uitgaand).toHaveLength(1);
    expect(handelingen()).toEqual([]);
  });

  describe('afhandelen zonder opnieuw te versturen (ADR-0038, aanvulling 2026-12-20)', () => {
    const NIET = '/meldingen/M-1/taken/TAAK-1/niet-opnieuw-versturen';
    const REDEN = 'Synthetische reden: de zorg is anders geregeld.';

    it('met een reden: 200 met vaste velden; no-store; geen nieuw bericht, de taak afgehandeld met de reden, één auditregel', async () => {
      const antwoord = await vraag('POST', NIET, await fatima(), { reden: REDEN });

      expect(antwoord.status).toBe(200);
      expect(antwoord.headers.get('cache-control')).toBe('no-store');
      expect(await antwoord.json()).toEqual({ taak: 'TAAK-1', status: 'afgehandeld', opnieuwVerstuurd: false });
      expect(opslag.uitgaand).toHaveLength(1);
      expect(opslag.taakafhandelingen).toEqual([{ taak: 'TAAK-1', door: 'u-fatima', tijdstip: NU, reden: REDEN }]);
      expect(handelingen()).toEqual(['vlietdorp: u-fatima taak afhandelen taak TAAK-1']);
    });

    it('zonder reden of zonder body: 422 met de reden en een auditregel; de taak blijft open', async () => {
      for (const body of [{}, { reden: '  ' }, undefined]) {
        const antwoord = await vraag('POST', NIET, await fatima(), body);
        expect(antwoord.status).toBe(422);
        expect(await antwoord.json()).toMatchObject({ reden: 'reden ontbreekt' });
      }
      expect(opslag.taakafhandelingen).toEqual([]);
      expect(handelingen()).toEqual(Array(3).fill('vlietdorp: u-fatima taak afhandelen geweigerd taak TAAK-1'));
    });

    it('een te lange reden: 422; een onbekend veld of een reden die geen tekst is: 400 zonder auditregel', async () => {
      const teLang = await vraag('POST', NIET, await fatima(), { reden: 'a'.repeat(501) });
      expect(teLang.status).toBe(422);
      expect(await teLang.json()).toMatchObject({ reden: 'reden te lang' });
      opslag.audit = [];

      expect((await vraag('POST', NIET, await fatima(), { reden: REDEN, door: 'x' })).status).toBe(400);
      expect((await vraag('POST', NIET, await fatima(), { reden: 7 })).status).toBe(400);
      expect((await vraag('POST', NIET, await fatima(), { reden: 'a'.repeat(1001) })).status).toBe(400);
      expect(opslag.taakafhandelingen).toEqual([]);
      expect(handelingen()).toEqual([]);
    });

    it('een tweede keer: 409 met de reden en een auditregel', async () => {
      await vraag('POST', NIET, await fatima(), { reden: REDEN });
      opslag.audit = [];

      const antwoord = await vraag('POST', NIET, await fatima(), { reden: REDEN });

      expect(antwoord.status).toBe(409);
      expect(await antwoord.json()).toMatchObject({ reden: 'taak al afgehandeld' });
      expect(handelingen()).toEqual(['vlietdorp: u-fatima taak afhandelen geweigerd taak TAAK-1']);
    });

    it('zonder toewijzing van de melding, zonder de rol consulent, een onbekende taak, een andere gemeente: 404 met een auditregel', async () => {
      const body = { reden: REDEN };
      expect((await vraag('POST', NIET, await token('u-daan', ['consulent']), body)).status).toBe(404);
      expect((await vraag('POST', NIET, await tara(), body)).status).toBe(404);
      expect(
        (await vraag('POST', '/meldingen/M-1/taken/TAAK-404/niet-opnieuw-versturen', await fatima(), body)).status,
      ).toBe(404);
      expect((await vraag('POST', NIET, await token('u-fatima', ['consulent'], 'heuvelstad'), body)).status).toBe(404);

      expect(opslag.taakafhandelingen).toEqual([]);
      expect(handelingen()).toEqual([
        'vlietdorp: u-daan taak afhandelen geweigerd melding M-1',
        'vlietdorp: u-tara taak afhandelen geweigerd melding M-1',
        'vlietdorp: u-fatima taak afhandelen geweigerd melding M-1',
        'heuvelstad: u-fatima taak afhandelen geweigerd melding M-1',
      ]);
    });

    it('een inwoner: 403; zonder token: 401; een ongeldig ID: 400; alle zonder auditregel', async () => {
      expect((await vraag('POST', NIET, await inwoner(), { reden: REDEN })).status).toBe(403);
      expect((await vraag('POST', NIET, undefined, { reden: REDEN })).status).toBe(401);
      expect(
        (await vraag('POST', '/meldingen/M-1/taken/a%20b/niet-opnieuw-versturen', await fatima(), { reden: REDEN }))
          .status,
      ).toBe(400);
      expect(opslag.taakafhandelingen).toEqual([]);
      expect(handelingen()).toEqual([]);
    });
  });
});

describe('een beschikking per post over HTTP (R-030)', () => {
  const briefPad = '/meldingen/M-1/beschikking/brief';
  const verzendPad = '/meldingen/M-1/beschikking/verzending';
  const hanna = () => token('u-hanna', ['teamleider', 'besluitvormer']);

  /** Zonder instemming met het portaal vastgesteld; de audit begint daarna leeg. */
  async function vastgesteld() {
    await aangeboden();
    opslag.instemmingen.clear();
    await vraag('POST', '/besluiten/A-1/goedkeuren', await tara(), { versie: 1, verslagversie: 1 });
    expect(await (await vraag('GET', '/besluiten/A-1', await hanna())).json()).toMatchObject({ kanaal: 'post' });
    const antwoord = await vraag('POST', '/besluiten/A-1/vaststellen', await hanna(), { versie: 1, verslagversie: 1 });
    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toMatchObject({ stand: 'vastgesteld, nog te versturen', bekendgemaaktOp: null });
    opslag.audit = [];
  }

  it('de consulent opent de brief en legt de verzending vast: 200, no-store, vaste velden en een auditregel', async () => {
    await vastgesteld();

    const brief = await vraag('POST', briefPad, await fatima(), {});
    expect(brief.status).toBe(200);
    expect(brief.headers.get('cache-control')).toBe('no-store');
    expect(Object.keys((await brief.json()) as object).sort()).toEqual([...BRIEF_VELDEN].sort());

    const verzonden = await vraag('POST', verzendPad, await fatima(), { dag: '2027-02-09' });
    expect(verzonden.status).toBe(200);
    expect(await verzonden.json()).toEqual({
      aanvraag: 'A-1',
      melding: 'M-1',
      verzondenOp: '2027-02-09',
      bezwaarTot: '2027-03-23',
      uitersteDatum: '2027-02-22',
      binnenBeslistermijn: true,
    });
    expect(handelingen()).toEqual([
      'vlietdorp: u-fatima brief openen beschikking A-1',
      'vlietdorp: ketenverzender toewijzen toewijzing BER-1',
      'vlietdorp: u-fatima verzending vastleggen beschikking A-1',
    ]);

    const nogEens = await vraag('POST', verzendPad, await fatima(), { dag: '2027-02-09' });
    expect(nogEens.status).toBe(409);
    expect(await nogEens.json()).toMatchObject({ reden: 'al bekendgemaakt' });
  });

  it('422 met de reden als de dag niet kan; 400 als de vorm niet klopt, zonder auditregel', async () => {
    await vastgesteld();
    const morgen = await vraag('POST', verzendPad, await fatima(), { dag: '2027-02-10' });
    expect(morgen.status).toBe(422);
    expect(await morgen.json()).toMatchObject({ reden: 'verzenddag in de toekomst' });
    opslag.audit = [];
    for (const body of [{}, { dag: 9 }, { dag: '2027-02-09', extra: true }]) {
      expect((await vraag('POST', verzendPad, await fatima(), body)).status).toBe(400);
    }
    expect(handelingen()).toEqual([]);
  });

  it.each([
    [briefPad, 'brief openen'],
    [verzendPad, 'verzending vastleggen'],
  ])(
    '%s: 401 zonder token, 404 met een auditregel zonder toewijzing, zonder rol en uit een andere gemeente',
    async (pad, handeling) => {
      await vastgesteld();
      const body = pad === verzendPad ? { dag: '2027-02-09' } : {};
      expect((await vraag('POST', pad, undefined, body)).status).toBe(401);
      const anderen = [
        ['u-karim', await token('u-karim', ['consulent']), 'vlietdorp'],
        ['u-tara', await tara(), 'vlietdorp'],
        ['u-fatima', await token('u-fatima', ['consulent'], 'heuvelstad'), 'heuvelstad'],
      ] as const;
      for (const [, sleutel] of anderen) expect((await vraag('POST', pad, sleutel, body)).status).toBe(404);
      expect(handelingen()).toEqual(anderen.map(([wie, , g]) => `${g}: ${wie} ${handeling} geweigerd melding M-1`));
      expect(opslag.verzendingen).toEqual([]);
    },
  );
});

describe('een aanvraag afwijzen en eerst laten reageren over HTTP (R-088, R-089)', () => {
  const pad = '/meldingen/M-1/beschikking';
  const AFWIJZING = {
    conceptversie: null,
    uitkomst: 'afwijzing',
    motivering: 'Synthetische motivering.',
    afwijzing: { gronden: ['eigen mogelijkheden'], steuntOpAfwijkendeGegevens: true },
  };
  const VRAAG = { afwijking: 'Synthetische afwijking.', uiterlijk: '2027-02-16' };

  it('van het concept via de vraag en de reactie naar de toets', async () => {
    const wie = await fatima();
    const opgeslagen = await vraag('PUT', `${pad}/concept`, wie, AFWIJZING);
    expect(opgeslagen.status).toBe(200);
    expect(await opgeslagen.json()).toMatchObject({
      concept: { versie: 1, uitkomst: 'afwijzing', afwijzing: { gronden: ['eigen mogelijkheden'] } },
      eerstReageren: 'reactie nog niet gevraagd',
    });
    const versies = { versie: 1, verslagversie: 1 };
    const teVroeg = await vraag('POST', `${pad}/aanbieden`, wie, versies);
    expect(teVroeg.status).toBe(422);
    expect(await teVroeg.json()).toMatchObject({ reden: 'reactie nog niet gevraagd' });

    opslag.instemmingen.clear();
    const gevraagd = await vraag('POST', `${pad}/reactieverzoek`, wie, VRAAG);
    expect(gevraagd.status).toBe(200);
    expect(await gevraagd.json()).toEqual({
      aanvraag: 'A-1',
      melding: 'M-1',
      uiterlijk: '2027-02-16',
      kanaal: 'post',
    });
    expect((await vraag('POST', `${pad}/reactieverzoek`, wie, VRAAG)).status).toBe(409);

    const brief = await vraag('POST', `${pad}/reactieverzoek/brief`, wie);
    expect(brief.status).toBe(200);
    expect(brief.headers.get('cache-control')).toBe('no-store');
    expect(Object.keys((await brief.json()) as object).sort()).toEqual([...REACTIEBRIEF_VELDEN].sort());

    const reactie = { vraag: 1, dag: '2027-02-09', weg: 'balie', inhoud: 'Synthetische reactie.' };
    expect((await vraag('POST', `${pad}/reactie`, wie, reactie)).status).toBe(200);
    expect((await vraag('POST', `${pad}/reactie`, wie, reactie)).status).toBe(409);
    expect((await vraag('POST', `${pad}/aanbieden`, wie, versies)).status).toBe(200);
  });

  it('uitstel: het nieuwe einde; een dag die niet kan 422', async () => {
    const uitstel = { ingestemdOp: '2027-02-09', weg: 'e-mail', eersteDag: '2027-02-10', laatsteDag: '2027-02-16' };
    const gelukt = await vraag('POST', `${pad}/uitstel`, await fatima(), uitstel);
    expect(gelukt.status).toBe(200);
    expect(await gelukt.json()).toEqual({ aanvraag: 'A-1', melding: 'M-1', uitersteDatum: '2027-03-01' });
    const anders = await vraag('POST', `${pad}/uitstel`, await fatima(), { ...uitstel, weg: 'telefoon' });
    expect(anders.status).toBe(422);
    expect(await anders.json()).toMatchObject({ reden: 'onbekende manier van instemmen' });
  });

  it('een onbekend veld of een verkeerd type: 400; een lege invoer: 422 met een reden', async () => {
    const wie = await fatima();
    for (const [route, body] of [
      ['concept', { ...AFWIJZING, afwijzing: { gronden: 'eigen mogelijkheden' } }],
      ['concept', { ...AFWIJZING, afwijzing: { opvang: true } }],
      ['reactieverzoek', { ...VRAAG, extra: 1 }],
      ['reactie', { vraag: 1, dag: 1 }],
      ['reactie', { dag: '2027-02-12' }],
      ['uitstel', { eersteDag: null }],
    ] as const) {
      expect((await vraag(route === 'concept' ? 'PUT' : 'POST', `${pad}/${route}`, wie, body)).status).toBe(400);
    }
    expect(handelingen()).toEqual([]);
    await vraag('PUT', `${pad}/concept`, wie, AFWIJZING);
    for (const route of ['reactieverzoek', 'uitstel']) {
      expect((await vraag('POST', `${pad}/${route}`, wie, {})).status).toBe(422);
    }
  });

  it.each(['reactieverzoek', 'reactieverzoek/brief', 'reactie', 'uitstel'])(
    '%s: zonder token 401; een ander dan de consulent van de melding en een andere gemeente 404, met een auditregel',
    async (route) => {
      const body = route === 'reactie' ? { vraag: 1 } : {};
      expect((await vraag('POST', `${pad}/${route}`, undefined, {})).status).toBe(401);
      for (const wie of [
        await tara(),
        await token('u-daan', ['consulent']),
        await token('u-fatima', ['consulent'], 'heuvelstad'),
      ]) {
        expect((await vraag('POST', `${pad}/${route}`, wie, body)).status).toBe(404);
      }
      expect(handelingen()).toHaveLength(3);
      expect(handelingen().every((r) => r.includes(' geweigerd melding M-1'))).toBe(true);
    },
  );
});

describe('om aanvulling vragen over HTTP (R-090)', () => {
  const pad = '/meldingen/M-1/beschikking';
  const VRAAG = { stukken: ['een offerte van de aannemer'], uiterlijk: '2027-02-23' };

  it('van de vraag via de brief tot het stuk er is', async () => {
    const wie = await fatima();
    opslag.instemmingen.clear();
    const gevraagd = await vraag('POST', `${pad}/aanvulverzoek`, wie, VRAAG);
    expect(gevraagd.status).toBe(200);
    expect(await gevraagd.json()).toEqual({
      aanvraag: 'A-1',
      melding: 'M-1',
      uiterlijk: '2027-02-23',
      kanaal: 'post',
    });
    const tweede = await vraag('POST', `${pad}/aanvulverzoek`, wie, VRAAG);
    expect(tweede.status).toBe(409);
    expect(await tweede.json()).toMatchObject({ reden: 'aanvulling al gevraagd' });

    const brief = await vraag('POST', `${pad}/aanvulverzoek/brief`, wie);
    expect(brief.status).toBe(200);
    expect(brief.headers.get('cache-control')).toBe('no-store');
    expect(Object.keys((await brief.json()) as object).sort()).toEqual([...AANVULBRIEF_VELDEN].sort());

    const stuk = { stuk: 1, dag: '2027-02-09', weg: 'balie' };
    const vastgelegd = await vraag('POST', `${pad}/aanvulling`, wie, stuk);
    expect(vastgelegd.status).toBe(200);
    expect(await vastgelegd.json()).toEqual({
      aanvraag: 'A-1',
      melding: 'M-1',
      ontvangenOp: '2027-02-09',
      stand: 'compleet',
    });
    expect((await vraag('POST', `${pad}/aanvulling`, wie, stuk)).status).toBe(409);
  });

  it('een onbekend veld of een verkeerd type: 400; wat niet kan: 422 met een reden', async () => {
    const wie = await fatima();
    for (const [route, body] of [
      ['aanvulverzoek', { ...VRAAG, extra: 1 }],
      ['aanvulverzoek', { ...VRAAG, stukken: 'een offerte' }],
      ['aanvulling', { dag: '2027-02-09', weg: 'balie' }],
      ['aanvulling', { stuk: 0 }],
    ] as const) {
      expect((await vraag('POST', `${pad}/${route}`, wie, body)).status).toBe(400);
    }
    expect(handelingen()).toEqual([]);
    const leeg = await vraag('POST', `${pad}/aanvulverzoek`, wie, {});
    expect(leeg.status).toBe(422);
    expect(await leeg.json()).toMatchObject({ reden: 'geen stuk ingevuld' });
    const concept = { conceptversie: null, uitkomst: 'niet behandelen', motivering: 'Synthetische motivering.' };
    const teVroeg = await vraag('PUT', `${pad}/concept`, wie, concept);
    expect(teVroeg.status).toBe(422);
    expect(await teVroeg.json()).toMatchObject({ reden: 'niet behandelen past niet' });
  });

  it.each(['aanvulverzoek', 'aanvulverzoek/brief', 'aanvulling'])(
    '%s: zonder token 401; een ander dan de consulent van de melding en een andere gemeente 404, met een auditregel',
    async (route) => {
      const body = route === 'aanvulling' ? { stuk: 1 } : {};
      expect((await vraag('POST', `${pad}/${route}`, undefined, body)).status).toBe(401);
      for (const wie of [
        await tara(),
        await token('u-daan', ['consulent']),
        await token('u-fatima', ['consulent'], 'heuvelstad'),
      ]) {
        expect((await vraag('POST', `${pad}/${route}`, wie, body)).status).toBe(404);
      }
      expect(handelingen()).toHaveLength(3);
      expect(handelingen().every((r) => r.includes(' geweigerd melding M-1'))).toBe(true);
    },
  );
});
