import 'reflect-metadata';
import { type INestApplication, Module } from '@nestjs/common';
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
import { TESTBSN_A } from '../../../testhulp/bsn.testhulp.js';
import { GeheugenAanvraagopslag } from '../../application/geheugen-aanvraagopslag.testhulp.js';
import { DOORGESTUURD_VELDEN, ZaakDoorsturen } from '../../application/zaak-doorsturen.js';
import { GESLOTEN_VELDEN, HEROPEND_VELDEN, ZaakSluiten } from '../../application/zaak-sluiten.js';
import { EINDEBRIEF_VELDEN, ZAAKEINDE_VELDEN, ZaakeindeInzien } from '../../application/zaakeinde-inzien.js';
import { ZaakeindeController } from './zaakeinde.controller.js';

// Doorsturen, sluiten, heropenen en de brief over HTTP (R-091, R-092; ADR-0055), met de echte guards en tokencontrole en de zaak in het geheugen. De
// negatieve gevallen (security.md): zonder token 401; een inwoner 403; de verkeerde rol, zonder toewijzing of een andere gemeente 404 met een
// auditregel. Tegen de echte database: zaakeinde.integratie.test.ts. Synthetische ID's; M-1 is van P-1 en ligt bij u-fatima.
const namen = ['vlietdorp', 'heuvelstad'];
const gemeenten = namen.map((g) => parseGemeente(g, namen));
/** 2027-02-08 om 10:15 Nederlandse tijd. */
const NU = '2027-02-08T09:15:00.000Z';

const opslag = new GeheugenAanvraagopslag();
// De opslag in het geheugen kent geen gemeente; alleen Vlietdorp heeft de melding.
const perGemeente = {
  binnen: <T>(
    gemeente: Parameters<GeheugenAanvraagopslag['binnen']>[0],
    werk: Parameters<GeheugenAanvraagopslag['binnen']>[1],
  ) => {
    if (gemeente === 'vlietdorp') return opslag.binnen(gemeente, werk) as Promise<T>;
    const leeg = new GeheugenAanvraagopslag();
    return leeg.binnen(gemeente, async (o) =>
      werk({ ...o, schrijfAudit: async (r) => void opslag.audit.push({ gemeente, regel: r }) }),
    ) as Promise<T>;
  },
};
let teller = 0;
const nieuwId = () => String((teller += 1));

@Module({
  controllers: [ZaakeindeController],
  providers: [
    { provide: ZaakDoorsturen, useValue: new ZaakDoorsturen(perGemeente, () => NU, nieuwId) },
    { provide: ZaakSluiten, useValue: new ZaakSluiten(perGemeente, () => NU, nieuwId) },
    { provide: ZaakeindeInzien, useValue: new ZaakeindeInzien(perGemeente, () => NU) },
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
  const module = await Test.createTestingModule({ imports: [AuthenticatieModule, TestModule] })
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
  teller = 0;
  opslag.audit = [];
  opslag.aanvragen = [];
  opslag.berichten = [];
  opslag.doorsturingen = [];
  opslag.sluithandelingen = [];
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
  opslag.cliënten = new Map([['M-1', 'P-1']]);
  opslag.instemmingen = new Set(['P-1']);
});

const post = async (pad: string, token: string | undefined, body: unknown = {}) =>
  fetch(`${basis}${pad}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });

const inwoner = () =>
  maakToken(sleutels, { realm: 'vlietdorp', rollen: ['inwoner'], sub: 'u-inwoner', bsn: TESTBSN_A });
const haal = async (pad: string, token: string | undefined) =>
  fetch(`${basis}${pad}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
const medewerker = (sub: string, rollen: string[], realm = 'vlietdorp') => maakToken(sleutels, { realm, rollen, sub });
const handelingen = () => opslag.audit.map((a) => `${a.gemeente}: ${a.regel.handeling} ${a.regel.objectId}`);

const fatima = () => medewerker('u-fatima', ['consulent']);
const DOORSTUREN = { soort: 'andere gemeente', naar: 'Heuvelstad', dag: '2027-02-08', reden: 'Synthetische reden.' };
const SLUITEN = { reden: 'cliënt wil niet verder', dag: '2027-02-08', weg: 'telefoon' };
const velden = async (antwoord: Response) => Object.keys((await antwoord.json()) as object).sort();

describe('het einde van een zaak (R-091, R-092)', () => {
  it('doorsturen: 201 met de vaste velden, no-store; een tweede keer 409 met de reden', async () => {
    const antwoord = await post('/meldingen/M-1/doorsturen', await fatima(), DOORSTUREN);
    expect(antwoord.status).toBe(201);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    expect(await velden(antwoord)).toEqual([...DOORGESTUURD_VELDEN].sort());
    const nogEens = await post('/meldingen/M-1/doorsturen', await fatima(), DOORSTUREN);
    expect(nogEens.status).toBe(409);
    expect(await nogEens.json()).toMatchObject({ reden: 'doorgestuurd' });
    expect(handelingen()).toEqual(['vlietdorp: doorsturen M-1', 'vlietdorp: doorsturen geweigerd M-1']);
  });

  it('sluiten en heropenen: 201 met de vaste velden; heropenen van een open zaak 409', async () => {
    const dicht = await post('/meldingen/M-1/sluiten', await fatima(), SLUITEN);
    expect(dicht.status).toBe(201);
    expect(await velden(dicht)).toEqual([...GESLOTEN_VELDEN].sort());
    const open = await post('/meldingen/M-1/heropenen', await fatima());
    expect(open.status).toBe(201);
    expect(await velden(open)).toEqual([...HEROPEND_VELDEN].sort());
    const nogEens = await post('/meldingen/M-1/heropenen', await fatima());
    expect(nogEens.status).toBe(409);
    expect(await nogEens.json()).toMatchObject({ reden: 'zaak niet gesloten' });
  });

  it('een fout in de invoer: 422 met de reden, niets vastgelegd', async () => {
    const toekomst = await post('/meldingen/M-1/doorsturen', await fatima(), { ...DOORSTUREN, dag: '2027-02-09' });
    expect(toekomst.status).toBe(422);
    expect(await toekomst.json()).toMatchObject({ reden: 'dag van doorsturen in de toekomst' });
    const dubbel = await post('/meldingen/M-1/sluiten', await fatima(), { reden: 'dubbel', andereZaak: '2027-000002' });
    expect(dubbel.status).toBe(422);
    expect(await dubbel.json()).toMatchObject({ reden: 'andere zaak niet gevonden' });
    expect([...opslag.doorsturingen, ...opslag.sluithandelingen]).toEqual([]);
  });

  it('het scherm en de brief: 200 met de vaste velden, no-store', async () => {
    const scherm = await haal('/meldingen/M-1/einde?peildatum=2027-02-08', await fatima());
    expect(scherm.status).toBe(200);
    expect(scherm.headers.get('cache-control')).toBe('no-store');
    expect(await velden(scherm)).toEqual([...ZAAKEINDE_VELDEN.antwoord].sort());
    expect((await post('/meldingen/M-1/einde/brief', await fatima())).status).toBe(409);
    opslag.instemmingen = new Set();
    await post('/meldingen/M-1/sluiten', await fatima(), SLUITEN);
    const brief = await post('/meldingen/M-1/einde/brief', await fatima());
    expect(brief.status).toBe(200);
    expect(brief.headers.get('cache-control')).toBe('no-store');
    expect(await velden(brief)).toEqual([...EINDEBRIEF_VELDEN].sort());
  });

  const ROUTES = [
    ['raadplegen', (id: string, t?: string) => haal(`/meldingen/${id}/einde`, t)],
    ['doorsturen', (id: string, t?: string) => post(`/meldingen/${id}/doorsturen`, t, DOORSTUREN)],
    ['zaak sluiten', (id: string, t?: string) => post(`/meldingen/${id}/sluiten`, t, SLUITEN)],
    ['zaak heropenen', (id: string, t?: string) => post(`/meldingen/${id}/heropenen`, t)],
    ['brief openen', (id: string, t?: string) => post(`/meldingen/${id}/einde/brief`, t)],
  ] as const;

  it.each(ROUTES)(
    '%s: zonder toewijzing, met een andere rol of uit een andere gemeente 404 met een auditregel',
    async (h, roep) => {
      expect((await roep('M-1', await medewerker('u-daan', ['consulent']))).status).toBe(404);
      expect((await roep('M-1', await medewerker('u-fatima', ['teamleider', 'toetser', 'besluitvormer']))).status).toBe(
        404,
      );
      expect((await roep('M-1', await medewerker('u-fatima', ['consulent'], 'heuvelstad'))).status).toBe(404);
      expect(handelingen()).toEqual([
        `vlietdorp: ${h} geweigerd M-1`,
        `vlietdorp: ${h} geweigerd M-1`,
        `heuvelstad: ${h} geweigerd M-1`,
      ]);
      expect([...opslag.doorsturingen, ...opslag.sluithandelingen]).toEqual([]);
    },
  );

  it.each(ROUTES)(
    '%s: een inwoner 403, zonder token 401, een ongeldig ID 400; alle zonder auditregel',
    async (_h, roep) => {
      expect((await roep('M-1', await inwoner())).status).toBe(403);
      expect((await roep('M-1')).status).toBe(401);
      expect((await roep('M%201', await fatima())).status).toBe(400);
      expect(handelingen()).toEqual([]);
    },
  );

  it('een onbekend veld: 400 zonder auditregel', async () => {
    expect((await post('/meldingen/M-1/doorsturen', await fatima(), { ...DOORSTUREN, bsn: 'x' })).status).toBe(400);
    expect((await post('/meldingen/M-1/sluiten', await fatima(), { ...SLUITEN, toelichting: 'x' })).status).toBe(400);
    expect(handelingen()).toEqual([]);
  });
});
