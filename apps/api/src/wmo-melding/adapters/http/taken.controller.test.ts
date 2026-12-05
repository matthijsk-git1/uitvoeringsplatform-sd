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
import { MIJN_TAAK_VELDEN, TakenBekijken } from '../../application/taken-bekijken.js';
import { TakenController } from './taken.controller.js';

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
) => ({ id, soort, melding, correctieverzoek, sinds }) satisfies OpenTaak;

// Per gemeente, per consulent; wat de database bij de toewijzing zou vinden. Een extra veld laat zien dat de use case
// alleen de vaste velden doorgeeft.
const OPEN: Record<string, Record<string, OpenTaak[]>> = {
  vlietdorp: {
    'u-fatima': [
      taak('T-3', 'correctieverzoek', 'M-2', '2026-11-20T10:00:00.000Z', 'CV-1'),
      { ...taak('T-1', 'overdracht', 'M-1', '2026-11-18T09:00:00.000Z'), ...{ kandidaat: 'P-9' } },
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

@Module({
  controllers: [TakenController],
  providers: [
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
      { id: 'T-1', soort: 'overdracht', melding: 'M-1', correctieverzoek: null, sinds: '2026-11-18T09:00:00.000Z' },
      {
        id: 'T-2',
        soort: 'mogelijke dubbele persoon',
        melding: 'M-1',
        correctieverzoek: null,
        sinds: '2026-11-19T09:00:00.000Z',
      },
      {
        id: 'T-3',
        soort: 'correctieverzoek',
        melding: 'M-2',
        correctieverzoek: 'CV-1',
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
