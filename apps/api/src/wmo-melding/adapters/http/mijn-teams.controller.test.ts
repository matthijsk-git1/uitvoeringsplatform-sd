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
import { MijnTeamsBekijken } from '../../application/mijn-teams-bekijken.js';
import type { MijnTeamstransacties } from '../../application/poorten.js';
import type { LidMetNaam } from '../../domain/team.js';
import { MijnTeamsController } from './mijn-teams.controller.js';
import { TESTBSN_A } from '../../../testhulp/bsn.testhulp.js';

// GET /mijn-teams over HTTP (ADR-0034), met de echte guards en tokencontrole, en een opslag in het geheugen per
// gemeente. De negatieve gevallen uit het plan: zonder, verlopen of vervalst token 401; een inwoner of consulent 403
// zonder auditregel. Tegen de echte database en Keycloak: mijn-teams.integratie.test.ts. Synthetische ID's en namen.
const namen = ['vlietdorp', 'heuvelstad'];
const gemeenten = namen.map((g) => parseGemeente(g, namen));

const LEDEN: Record<string, LidMetNaam[]> = {
  vlietdorp: [
    { team: 'noord', medewerker: 'u-tara', rol: 'teamleider', naam: 'Tara Synthetisch' },
    { team: 'noord', medewerker: 'u-fatima', rol: 'consulent', naam: 'Fatima Synthetisch' },
    { team: 'zuid', medewerker: 'u-tara', rol: 'consulent', naam: 'Tara Synthetisch' },
  ],
  heuvelstad: [
    { team: 'west', medewerker: 'u-hanna', rol: 'teamleider', naam: null },
    { team: 'west', medewerker: 'u-iris', rol: 'consulent', naam: 'Iris Synthetisch' },
  ],
};
const TEAMS: Record<string, { id: string; naam: string }[]> = {
  vlietdorp: [
    { id: 'noord', naam: 'Team Noord' },
    { id: 'zuid', naam: 'Team Zuid' },
  ],
  heuvelstad: [{ id: 'west', naam: 'Team West' }],
};

const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
const gelezen: GemeenteId[] = [];
const transacties: MijnTeamstransacties = {
  binnen: async (gemeente, werk) => {
    gelezen.push(gemeente);
    const leden = LEDEN[gemeente] ?? [];
    return werk({
      lidmaatschappenVan: async (medewerker) =>
        leden.filter((l) => l.medewerker === medewerker).map(({ team, rol }) => ({ team, rol })),
      teams: async (ids) => (TEAMS[gemeente] ?? []).filter((t) => ids.includes(t.id)),
      verdeelregels: async () => [],
      teamsMetTeamleider: async () =>
        (TEAMS[gemeente] ?? []).filter((t) => leden.some((l) => l.team === t.id && l.rol === 'teamleider')),
      ledenVan: async (teams) => leden.filter((l) => teams.includes(l.team)),
      schrijfAudit: async (regel) => void audit.push({ gemeente, regel }),
    });
  },
};

@Module({
  controllers: [MijnTeamsController],
  providers: [
    { provide: MijnTeamsBekijken, useValue: new MijnTeamsBekijken(transacties, () => '2026-11-16T09:00:00.000Z') },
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
  fetch(`${basis}/mijn-teams`, token ? { headers: { authorization: `Bearer ${token}` } } : undefined);

describe('GET /mijn-teams (ADR-0034)', () => {
  it('tara: Team Noord met Fatima, niet Zuid (daar is ze alleen consulent); een auditregel per team', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['teamleider'], sub: 'u-tara' });

    const antwoord = await vraag(token);

    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    expect(await antwoord.json()).toEqual({
      teams: [
        {
          id: 'noord',
          naam: 'Team Noord',
          verdeling: 'geen',
          consulenten: [{ id: 'u-fatima', naam: 'Fatima Synthetisch' }],
          andereTeams: [],
        },
      ],
    });
    expect(audit).toEqual([
      {
        gemeente: 'vlietdorp',
        regel: {
          actor: 'u-tara',
          actortype: 'medewerker',
          handeling: 'raadplegen',
          objecttype: 'team',
          objectId: 'noord',
          doel: 'werk verdelen',
        },
      },
    ]);
  });

  it('hanna in Heuvelstad: alleen het team van Heuvelstad, alleen in Heuvelstad gelezen', async () => {
    const token = await maakToken(sleutels, { realm: 'heuvelstad', rollen: ['teamleider'], sub: 'u-hanna' });

    const antwoord = await vraag(token);

    expect(await antwoord.json()).toEqual({
      teams: [
        {
          id: 'west',
          naam: 'Team West',
          verdeling: 'geen',
          consulenten: [{ id: 'u-iris', naam: 'Iris Synthetisch' }],
          andereTeams: [],
        },
      ],
    });
    expect(gelezen).toEqual(['heuvelstad']);
    expect(audit.map((a) => a.gemeente)).toEqual(['heuvelstad']);
  });

  it('een teamleider zonder team: 200 met een lege lijst, geen auditregel', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['teamleider'], sub: 'u-nieuw' });

    const antwoord = await vraag(token);

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ teams: [] });
    expect(audit).toEqual([]);
  });

  it('zonder token: 401, niets gelezen', async () => {
    expect((await vraag()).status).toBe(401);
    expect(gelezen).toEqual([]);
  });

  it('een verlopen token: 401, niets gelezen', async () => {
    const token = await maakToken(sleutels, {
      realm: 'vlietdorp',
      rollen: ['teamleider'],
      sub: 'u-tara',
      verlooptOver: '-1m',
    });

    expect((await vraag(token)).status).toBe(401);
    expect(gelezen).toEqual([]);
  });

  it('een vervalst token (Vlietdorp als issuer, ondertekend met de sleutel van Heuvelstad): 401', async () => {
    const token = await maakToken(sleutels, {
      realm: 'vlietdorp',
      sleutelVan: 'heuvelstad',
      rollen: ['teamleider'],
      sub: 'u-tara',
    });

    expect((await vraag(token)).status).toBe(401);
    expect(gelezen).toEqual([]);
  });

  it('een gemanipuleerde payload (rol teamleider erbij, niet opnieuw ondertekend): 401', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['consulent'], sub: 'u-fatima' });
    const [kop, , handtekening] = token.split('.');
    const payload = Buffer.from(
      JSON.stringify({
        ...JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')),
        realm_access: { roles: ['teamleider'] },
      }),
    ).toString('base64url');

    expect((await vraag([kop, payload, handtekening].join('.'))).status).toBe(401);
    expect(gelezen).toEqual([]);
  });

  it.each([
    ['een consulent (ook met een lidmaatschap in een team)', 'u-fatima', ['consulent']],
    ['een consulent met het interne ID van een teamleider', 'u-tara', ['consulent']],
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
