import 'reflect-metadata';
import { type INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { pasInstellingenToe } from '../../../app-instellingen.js';
import type { AuditRegel } from '../../../audit/audittrail.js';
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
import { type GemeenteId, parseGemeente } from '../../../gemeente/gemeente.js';
import { TESTBSN_A } from '../../../testhulp/bsn.testhulp.js';
import type { OpenTaak, OpenTakenLezer } from '../../application/poorten.js';
import { DubbelePersoonBeoordelen } from '../../application/dubbele-persoon-beoordelen.js';
import { GeheugenTaakopslag } from '../../application/geheugen-taakopslag.testhulp.js';
import { OverdrachtAfhandelen } from '../../application/overdracht-afhandelen.js';
import { MIJN_TAAK_VELDEN, TakenBekijken } from '../../application/taken-bekijken.js';
import { TakenController } from './taken.controller.js';
import type { Taaktransacties } from '../../application/taakopslag.js';
import { zaaknummerBij } from '../../../testhulp/zaaknummer.testhulp.js';

// GET /taken over HTTP (W7; ADR-0029, aanvulling 2026-12-05), met de echte guards en tokencontrole, en open taken in
// het geheugen per gemeente en consulent. De negatieve gevallen (security.md): zonder, verlopen of vervalst token 401;
// een teamleider of inwoner 403 zonder auditregel; de taken van een collega of van een andere gemeente niet. Tegen de
// echte database en Keycloak: taken.integratie.test.ts. Synthetische ID's.
const namen = ['vlietdorp', 'heuvelstad'];
const gemeenten = namen.map((g) => parseGemeente(g, namen));

const taak = (
  id: string,
  soort: OpenTaak['soort'],
  melding: string,
  sinds: string,
  correctieverzoek: string | null = null,
) => ({ id, soort, melding, zaaknummer: zaaknummerBij(melding), correctieverzoek, sinds }) satisfies OpenTaak;

// Per gemeente, per consulent; wat de database bij de toewijzing zou vinden. Een extra veld laat zien dat de use case
// alleen de vaste velden doorgeeft.
const OPEN: Record<string, Record<string, OpenTaak[]>> = {
  vlietdorp: {
    'u-fatima': [
      taak('T-3', 'correctieverzoek', 'M-2', '2026-11-20T10:00:00.000Z', 'CV-1'),
      {
        ...taak('T-1', 'overdracht', 'M-1', '2026-11-18T09:00:00.000Z'),
        vorigeConsulent: { naam: 'Daan' },
        ...{ kandidaat: 'P-9' },
      },
      taak('T-2', 'mogelijke dubbele persoon', 'M-1', '2026-11-19T09:00:00.000Z'),
    ],
    'u-daan': [taak('T-9', 'overdracht', 'M-9', '2026-11-18T09:00:00.000Z')],
  },
  heuvelstad: { 'u-iris': [taak('T-5', 'overdracht', 'M-5', '2026-11-18T09:00:00.000Z')] },
};

const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
const gelezen: { gemeente: GemeenteId; consulent: string }[] = [];
const lezer: OpenTakenLezer = {
  openTakenVan: async (gemeente, consulent) => {
    gelezen.push({ gemeente, consulent });
    return OPEN[gemeente]?.[consulent] ?? [];
  },
};

// Voor het afhandelen (besluit 6): een melding van u-fatima met een open overdracht, in het geheugen.
const taakopslag = new GeheugenTaakopslag();
/** Heuvelstad heeft een eigen, lege opslag. */
const vanHeuvelstad = new GeheugenTaakopslag();
const transacties: Taaktransacties = {
  binnen: (gemeente, werk) => (gemeente === 'heuvelstad' ? vanHeuvelstad : taakopslag).binnen(gemeente, werk),
};

@Module({
  controllers: [TakenController],
  providers: [
    {
      provide: OverdrachtAfhandelen,
      useValue: new OverdrachtAfhandelen(transacties, () => '2026-11-20T10:00:00.000Z'),
    },
    {
      provide: DubbelePersoonBeoordelen,
      useValue: new DubbelePersoonBeoordelen(transacties, () => '2026-11-20T10:00:00.000Z'),
    },
    {
      provide: TakenBekijken,
      useValue: new TakenBekijken(lezer, {
        schrijf: async (gemeente: GemeenteId, regel: AuditRegel) => void audit.push({ gemeente, regel }),
      }),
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
  audit.length = 0;
  gelezen.length = 0;
  taakopslag.audit = [];
  vanHeuvelstad.audit = [];
  taakopslag.meldingen = [
    {
      id: 'M-1',
      zaaknummer: '2027-000001',
      meldingsdatum: '2026-11-02',
      toegewezenAan: 'u-fatima',
      status: 'in behandeling',
      team: 'T-V1',
    },
  ];
  taakopslag.taken = [
    { id: 'T-1', melding: 'M-1', soort: 'overdracht', correctieverzoek: null, afgehandeld: null },
    { id: 'T-2', melding: 'M-1', soort: 'mogelijke dubbele persoon', correctieverzoek: null, afgehandeld: null },
  ];
  taakopslag.dubbelen.set('T-2', {
    persoon: { voornamen: 'Sam', postcode: '0000 ZZ', huisnummer: '7' },
    kandidaat: { id: 'P-9', voornamen: 'Sam', postcode: '0000 YY', huisnummer: null },
  });
});

const vraag = async (token?: string) =>
  fetch(`${basis}/taken`, token ? { headers: { authorization: `Bearer ${token}` } } : undefined);

const raadplegen = (gemeente: string, actor: string, melding: string) => ({
  gemeente,
  regel: {
    actor,
    actortype: 'medewerker',
    handeling: 'raadplegen',
    objecttype: 'melding',
    objectId: melding,
    doel: 'onderzoek',
  },
});

describe('GET /taken (W7)', () => {
  it('fatima: haar open taken, de oudste eerst, alleen de vaste velden; één auditregel per melding (besluit 5)', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['consulent'], sub: 'u-fatima' });

    const antwoord = await vraag(token);

    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    const { taken } = (await antwoord.json()) as { taken: Record<string, unknown>[] };
    expect(taken).toEqual([
      {
        id: 'T-1',
        soort: 'overdracht',
        melding: 'M-1',
        zaaknummer: '2027-000001',
        correctieverzoek: null,
        retourbericht: null,
        vorigeConsulent: { naam: 'Daan' },
        sinds: '2026-11-18T09:00:00.000Z',
      },
      {
        id: 'T-2',
        soort: 'mogelijke dubbele persoon',
        melding: 'M-1',
        zaaknummer: '2027-000001',
        correctieverzoek: null,
        retourbericht: null,
        vorigeConsulent: null,
        sinds: '2026-11-19T09:00:00.000Z',
      },
      {
        id: 'T-3',
        soort: 'correctieverzoek',
        melding: 'M-2',
        zaaknummer: '2027-000002',
        correctieverzoek: 'CV-1',
        retourbericht: null,
        vorigeConsulent: null,
        sinds: '2026-11-20T10:00:00.000Z',
      },
    ]);
    for (const t of taken) expect(Object.keys(t).sort()).toEqual([...MIJN_TAAK_VELDEN].sort());
    expect(audit).toEqual([raadplegen('vlietdorp', 'u-fatima', 'M-1'), raadplegen('vlietdorp', 'u-fatima', 'M-2')]);
    expect(gelezen).toEqual([{ gemeente: 'vlietdorp', consulent: 'u-fatima' }]);
  });

  it('iris in Heuvelstad: alleen haar taak, alleen in Heuvelstad gelezen en geschreven', async () => {
    const token = await maakToken(sleutels, { realm: 'heuvelstad', rollen: ['consulent'], sub: 'u-iris' });

    const { taken } = (await (await vraag(token)).json()) as { taken: { id: string }[] };

    expect(taken.map((t) => t.id)).toEqual(['T-5']);
    expect(gelezen).toEqual([{ gemeente: 'heuvelstad', consulent: 'u-iris' }]);
    expect(audit.map((a) => a.gemeente)).toEqual(['heuvelstad']);
  });

  it('een consulent met het ID van een collega in een andere gemeente: niets van die collega', async () => {
    const token = await maakToken(sleutels, { realm: 'heuvelstad', rollen: ['consulent'], sub: 'u-fatima' });

    const antwoord = await vraag(token);

    expect(await antwoord.json()).toEqual({ taken: [] });
    expect(gelezen).toEqual([{ gemeente: 'heuvelstad', consulent: 'u-fatima' }]);
    expect(audit).toEqual([]);
  });

  it('een consulent zonder open taken: 200 met een lege lijst, geen auditregel', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['consulent'], sub: 'u-nieuw' });

    const antwoord = await vraag(token);

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ taken: [] });
    expect(audit).toEqual([]);
  });

  it('zonder token: 401, niets gelezen', async () => {
    expect((await vraag()).status).toBe(401);
    expect(gelezen).toEqual([]);
  });

  it('een verlopen token: 401, niets gelezen', async () => {
    const token = await maakToken(sleutels, {
      realm: 'vlietdorp',
      rollen: ['consulent'],
      sub: 'u-fatima',
      verlooptOver: '-1m',
    });

    expect((await vraag(token)).status).toBe(401);
    expect(gelezen).toEqual([]);
  });

  it('een vervalst token (Vlietdorp als issuer, ondertekend met de sleutel van Heuvelstad): 401', async () => {
    const token = await maakToken(sleutels, {
      realm: 'vlietdorp',
      sleutelVan: 'heuvelstad',
      rollen: ['consulent'],
      sub: 'u-fatima',
    });

    expect((await vraag(token)).status).toBe(401);
    expect(gelezen).toEqual([]);
  });

  it.each([
    ['een teamleider', 'u-tara', ['teamleider']],
    ['een teamleider met het interne ID van een consulent', 'u-fatima', ['teamleider']],
    ['een inwoner', 'u-kees', ['inwoner']],
  ])('%s: 403, geen auditregel, niets gelezen', async (_omschrijving, sub, rollen) => {
    const token = await maakToken(sleutels, {
      realm: 'vlietdorp',
      rollen,
      sub,
      ...(rollen.includes('inwoner') ? { bsn: TESTBSN_A } : {}),
    });

    expect((await vraag(token)).status).toBe(403);
    expect(audit).toEqual([]);
    expect(gelezen).toEqual([]);
  });
});

describe('POST /meldingen/:id/taken/:taak/afhandelen (besluit 6)', () => {
  const handelAf = async (token?: string, pad = '/meldingen/M-1/taken/T-1/afhandelen') =>
    fetch(`${basis}${pad}`, {
      method: 'POST',
      ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}),
    });

  it('fatima, met de melding: 200, afgehandeld, een auditregel op de taak', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['consulent'], sub: 'u-fatima' });

    const antwoord = await handelAf(token);

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ taak: 'T-1', status: 'afgehandeld' });
    expect(taakopslag.audit.map((a) => [a.gemeente, a.regel.handeling, a.regel.objecttype])).toEqual([
      ['vlietdorp', 'taak afhandelen', 'taak'],
    ]);
  });

  it('een tweede keer: 409', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['consulent'], sub: 'u-fatima' });
    await handelAf(token);

    expect((await handelAf(token)).status).toBe(409);
  });

  it.each([
    ['zonder toewijzing (daan)', 'vlietdorp', ['consulent'], 'u-daan'],
    ['een teamleider', 'vlietdorp', ['teamleider'], 'u-tara'],
  ])('%s: 404 met een auditregel geweigerd, niets afgehandeld', async (_naam, realm, rollen, sub) => {
    const token = await maakToken(sleutels, { realm, rollen, sub });

    expect((await handelAf(token)).status).toBe(404);
    expect(taakopslag.audit.map((a) => a.regel.handeling)).toEqual(['taak afhandelen geweigerd']);
    expect(taakopslag.taken[0]?.afgehandeld).toBeNull();
  });

  it('fatima met een token van een andere gemeente: 404 met een auditregel daar, niets in Vlietdorp', async () => {
    const token = await maakToken(sleutels, { realm: 'heuvelstad', rollen: ['consulent'], sub: 'u-fatima' });

    expect((await handelAf(token)).status).toBe(404);
    expect(vanHeuvelstad.audit.map((a) => [a.gemeente, a.regel.handeling])).toEqual([
      ['heuvelstad', 'taak afhandelen geweigerd'],
    ]);
    expect(taakopslag.audit).toEqual([]);
    expect(taakopslag.taken[0]?.afgehandeld).toBeNull();
  });

  it('een inwoner: 403, geen auditregel', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['inwoner'], sub: 'u-kees', bsn: TESTBSN_A });

    expect((await handelAf(token)).status).toBe(403);
    expect(taakopslag.audit).toEqual([]);
  });

  it('zonder token: 401, geen auditregel', async () => {
    expect((await handelAf()).status).toBe(401);
    expect(taakopslag.audit).toEqual([]);
  });

  it('een ongeldig taak-ID in het pad: 400 zonder auditregel', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['consulent'], sub: 'u-fatima' });

    expect((await handelAf(token, '/meldingen/M-1/taken/T%201/afhandelen')).status).toBe(400);
    expect(taakopslag.audit).toEqual([]);
  });
});

describe('een mogelijke dubbele persoon beoordelen (R-006, AUD-076)', () => {
  const PAD = '/meldingen/M-1/taken/T-2';
  const fatima = () => maakToken(sleutels, { realm: 'vlietdorp', rollen: ['consulent'], sub: 'u-fatima' });
  const vergelijk = async (token?: string) =>
    fetch(`${basis}${PAD}/vergelijking`, token ? { headers: { authorization: `Bearer ${token}` } } : undefined);
  const geenDubbele = async (token: string | undefined, lichaam: unknown) =>
    fetch(`${basis}${PAD}/geen-dubbele`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(lichaam),
    });

  it('fatima vergelijkt: alleen wat gelijk is en wat niet, zonder gegevens of ID van de ander', async () => {
    const antwoord = await vergelijk(await fatima());

    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    expect(await antwoord.json()).toEqual({
      taak: 'T-2',
      voornamen: 'gelijk',
      postcode: 'verschilt',
      huisnummer: 'onbekend',
    });
  });

  it('met een reden: 200; daarna 409, en ook vergelijken is dan 409', async () => {
    const token = await fatima();

    const antwoord = await geenDubbele(token, { reden: 'identiteit vastgesteld' });

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ taak: 'T-2', status: 'afgehandeld' });
    expect((await geenDubbele(token, { reden: 'identiteit vastgesteld' })).status).toBe(409);
    expect((await vergelijk(token)).status).toBe(409);
  });

  it.each([
    [{}, 'reden ontbreekt'],
    [{ reden: 'zomaar' }, 'onbekende reden'],
  ])('%j: 422 met de reden %s, en de taak blijft open', async (lichaam, reden) => {
    const antwoord = await geenDubbele(await fatima(), lichaam);

    expect(antwoord.status).toBe(422);
    expect(await antwoord.json()).toMatchObject({ statusCode: 422, reden });
    expect(taakopslag.taken[1]?.afgehandeld).toBeNull();
  });

  it('een onbekend veld: 400, zonder auditregel', async () => {
    expect((await geenDubbele(await fatima(), { reden: 'identiteit vastgesteld', bsn: '1' })).status).toBe(400);
    expect(taakopslag.audit).toEqual([]);
  });

  it.each([
    ['zonder toewijzing (daan)', ['consulent'], 'u-daan'],
    ['een teamleider', ['teamleider'], 'u-tara'],
  ])('%s: twee keer 404 met een auditregel, en niets te zien', async (_naam, rollen, sub) => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen, sub });

    const antwoord = await vergelijk(token);
    expect(antwoord.status).toBe(404);
    expect(JSON.stringify(await antwoord.json())).not.toContain('gelijk');
    expect((await geenDubbele(token, { reden: 'identiteit vastgesteld' })).status).toBe(404);
    expect(taakopslag.audit.map((a) => a.regel.handeling)).toEqual([
      'raadplegen geweigerd',
      'taak afhandelen geweigerd',
    ]);
  });

  it('fatima met een token van een andere gemeente: twee keer 404 met een auditregel daar, niets in Vlietdorp', async () => {
    const token = await maakToken(sleutels, { realm: 'heuvelstad', rollen: ['consulent'], sub: 'u-fatima' });

    expect((await vergelijk(token)).status).toBe(404);
    expect((await geenDubbele(token, { reden: 'identiteit vastgesteld' })).status).toBe(404);
    expect(vanHeuvelstad.audit.map((a) => a.regel.handeling)).toEqual([
      'raadplegen geweigerd',
      'taak afhandelen geweigerd',
    ]);
    expect(taakopslag.audit).toEqual([]);
    expect(taakopslag.taken[1]?.afgehandeld).toBeNull();
  });

  it('zonder token 401, en een inwoner 403: geen auditregel', async () => {
    const inwoner = await maakToken(sleutels, {
      realm: 'vlietdorp',
      rollen: ['inwoner'],
      sub: 'u-kees',
      bsn: TESTBSN_A,
    });

    expect((await vergelijk()).status).toBe(401);
    expect((await geenDubbele(undefined, {})).status).toBe(401);
    expect((await vergelijk(inwoner)).status).toBe(403);
    expect((await geenDubbele(inwoner, {})).status).toBe(403);
    expect(taakopslag.audit).toEqual([]);
  });
});
