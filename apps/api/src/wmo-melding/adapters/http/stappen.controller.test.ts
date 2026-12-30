import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../../audit/audittrail.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { startTestApi, type TestApi, type Testgemeente } from '../../../testhulp/api.testhulp.js';
import { StappenBekijken, type Zaakmomenten } from '../../application/stappen-bekijken.js';
import { StappenController } from './stappen.controller.js';

// De routes van "Waar ligt het werk" over HTTP (R-083; ADR-0053). Zonder de rol teamleider 403 zonder auditregel; een ander team of een andere
// gemeente 404 met één auditregel in de eigen gemeente. Synthetische ID's.
const OVERZICHT = '/teamwerkvoorraad/stappen';
const ONDERZOEK = '/teams/T-V1/stappen/onderzoek';

const M1: Zaakmomenten = {
  melding: {
    id: 'M-1',
    zaaknummer: '2027-000001',
    meldingsdatum: '2027-03-01',
    toegewezenAan: 'C-15',
    status: 'in behandeling',
    team: 'T-V1',
  },
  momenten: {
    eersteConsulent: '2027-03-02T09:00:00.000Z',
    zonderConsulentSinds: null,
    laatsteVerstrekking: null,
    aanbieding: null,
    teVersturenSinds: null,
    openTaakSinds: null,
    wachtOpAanbiederSinds: null,
  },
};

let audit: { gemeente: string; regel: AuditRegel }[];
let api: TestApi;
let tara: string;

beforeAll(async () => {
  const alleenInVlietdorp = <T>(gemeente: unknown, rijen: T[]): T[] =>
    gemeente === ('vlietdorp' satisfies Testgemeente) ? rijen : [];
  api = await startTestApi({
    controllers: [StappenController],
    providers: [
      {
        provide: StappenBekijken,
        useValue: new StappenBekijken(
          {
            lidmaatschappenVan: async (gemeente, medewerker) =>
              medewerker === 'u-tara' ? alleenInVlietdorp(gemeente, [{ team: 'T-V1', rol: 'teamleider' }]) : [],
          },
          {
            bijTeams: async (gemeente) => alleenInVlietdorp(gemeente, [M1]),
            teamnamen: async (gemeente) => alleenInVlietdorp(gemeente, [{ id: 'T-V1', naam: 'Team Noord' }]),
            toetst: async () => false,
            afgerond: async () => ({ besluiten: [], antwoorden: [] }),
            signaalgrenzen: async () => [],
          },
          { schrijf: async (gemeente, regel) => void audit.push({ gemeente, regel }) },
          () => kalenderdatum('2027-03-31'),
        ),
      },
    ],
  });
  tara = await api.token('u-tara', ['teamleider']);
});
afterAll(async () => {
  await api?.sluit();
});
beforeEach(() => {
  audit = [];
});

const sporen = () => audit.map(({ gemeente, regel: r }) => [gemeente, r.handeling, r.objecttype, r.objectId]);

describe('de teamleider van het team', () => {
  it('ziet de aantallen, met één auditregel per team en zonder iets in een cache', async () => {
    const antwoord = await api.vraag('GET', OVERZICHT, tara);
    expect(antwoord).toMatchObject({ status: 200, body: { peildatum: '2027-03-31', teams: [{ id: 'T-V1' }] } });
    expect(antwoord.kop.get('cache-control')).toBe('no-store');
    expect(sporen()).toEqual([['vlietdorp', 'stappen raadplegen', 'team', 'T-V1']]);
  });

  it('ziet de zaken in een stap op een peildatum, met één auditregel per zaak', async () => {
    const antwoord = await api.vraag('GET', `${ONDERZOEK}?peildatum=2027-03-12`, tara);
    expect(antwoord).toMatchObject({
      status: 200,
      body: { stap: 'onderzoek', team: { naam: 'Team Noord' }, zaken: [{ zaaknummer: '2027-000001', dagen: 10 }] },
    });
    expect(sporen()).toEqual([['vlietdorp', 'raadplegen', 'melding', 'M-1']]);
  });

  it.each([
    ['een onbekende stap', '/teams/T-V1/stappen/koffie'],
    ['een team-ID van de verkeerde vorm', '/teams/T%201/stappen/onderzoek'],
    ['een ongeldige peildatum', `${ONDERZOEK}?peildatum=2027-02-30`],
    ['een ongeldige peildatum bij de aantallen', `${OVERZICHT}?peildatum=morgen`],
  ])('%s: 400 zonder auditregel', async (_omschrijving, pad) => {
    expect((await api.vraag('GET', pad, tara)).status).toBe(400);
    expect(audit).toEqual([]);
  });
});

describe('wie er niet bij mag', () => {
  it.each([OVERZICHT, ONDERZOEK])(
    'GET %s zonder token 401, zonder de rol teamleider 403, zonder auditregel',
    async (pad) => {
      expect((await api.vraag('GET', pad)).status).toBe(401);
      for (const rol of ['consulent', 'jeugdteamleider', 'toetser', 'besluitvormer', 'inwoner']) {
        expect((await api.vraag('GET', pad, await api.token('u-tara', [rol]))).status).toBe(403);
      }
      expect(audit).toEqual([]);
    },
  );

  it('een teamleider van een ander team: 404 met één auditregel op het team', async () => {
    const tim = await api.token('u-tim', ['teamleider']);
    expect((await api.vraag('GET', ONDERZOEK, tim)).status).toBe(404);
    expect(sporen()).toEqual([['vlietdorp', 'stappen raadplegen geweigerd', 'team', 'T-V1']]);
  });

  it('dezelfde teamleider vanuit een andere gemeente: geen aantallen, en 404 in de audit van die gemeente', async () => {
    const elders = await api.token('u-tara', ['teamleider'], 'heuvelstad');
    expect(await api.vraag('GET', OVERZICHT, elders)).toMatchObject({ status: 200, body: { teams: [] } });
    expect((await api.vraag('GET', ONDERZOEK, elders)).status).toBe(404);
    expect(sporen()).toEqual([['heuvelstad', 'stappen raadplegen geweigerd', 'team', 'T-V1']]);
  });
});
