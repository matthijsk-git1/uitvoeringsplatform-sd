import 'reflect-metadata';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import { startTestApi, type TestApi } from '../../../testhulp/api.testhulp.js';
import type { Gebruiksopslag } from '../../application/gebruik-tellen.js';
import { GebruikTellen } from '../../application/gebruik-tellen.js';
import { GeheugenGebruiksopslag } from '../../application/geheugen-gebruiksopslag.testhulp.js';
import { GebruikController } from './gebruik.controller.js';

// De routes van R-087 over HTTP, met de echte guards. In Vlietdorp staat het tellen aan, in Heuvelstad uit.
let api: TestApi;
let opslagen: Record<string, GeheugenGebruiksopslag>;
const van = (gemeente: GemeenteId) => opslagen[gemeente] as GeheugenGebruiksopslag;
const opslag: Gebruiksopslag = {
  staatAan: (g) => van(g).staatAan(),
  medewerkersMet: (g, rol) => van(g).medewerkersMet(g, rol),
  telOp: (g, ...rest) => van(g).telOp(g, ...rest),
};

beforeAll(async () => {
  api = await startTestApi({
    controllers: [GebruikController],
    providers: [
      {
        provide: GebruikTellen,
        useValue: new GebruikTellen(opslag, () => '2026-12-30T10:15:00Z', { fout: () => undefined }),
      },
    ],
  });
});
afterAll(() => api?.sluit());
beforeEach(() => {
  opslagen = {
    vlietdorp: new GeheugenGebruiksopslag({ aan: true, medewerkers: { consulent: 5 } }),
    heuvelstad: new GeheugenGebruiksopslag({ aan: false, medewerkers: { consulent: 5 } }),
  };
});

const begonnen = { soort: 'begonnen', formulier: 'verslag' };

describe('GET en POST /gebruik', () => {
  it('telt in de gemeente uit het token, en nergens anders', async () => {
    const token = await api.token('u-fatima', ['consulent']);

    expect((await api.vraag('GET', '/gebruik', token)).body).toEqual({ tellen: true });
    expect(await api.vraag('POST', '/gebruik', token, begonnen)).toMatchObject({ status: 204, body: undefined });

    expect(opslagen['vlietdorp']?.tellers).toEqual({ '2026-12-28 begonnen verslag ': 1 });
    expect(opslagen['heuvelstad']?.tellers).toEqual({});
  });

  it('staat het in de gemeente uit, dan hetzelfde antwoord zonder teller', async () => {
    const token = await api.token('u-hanna', ['consulent'], 'heuvelstad');

    expect((await api.vraag('GET', '/gebruik', token)).body).toEqual({ tellen: false });
    expect((await api.vraag('POST', '/gebruik', token, begonnen)).status).toBe(204);

    expect(opslagen['heuvelstad']?.tellers).toEqual({});
  });

  it.each([['inwoner'], ['beheerder'], ['goedkeurder']])('een %s krijgt 403', async (rol) => {
    const token = await api.token('u-ander', [rol]);
    expect((await api.vraag('GET', '/gebruik', token)).status).toBe(403);
    expect((await api.vraag('POST', '/gebruik', token, begonnen)).status).toBe(403);
  });

  it('zonder token 401', async () => {
    expect((await api.vraag('POST', '/gebruik', undefined, begonnen)).status).toBe(401);
  });

  it.each([
    ['een zaak', { ...begonnen, zaak: 'M-1' }],
    ['een medewerker', { ...begonnen, medewerker: 'u-fatima' }],
    ['een tijdstip', { ...begonnen, tijdstip: '2026-12-30T10:15:00Z' }],
    ['een onbekende soort', { soort: 'bekeken', formulier: 'verslag' }],
    ['een lange tekst', { soort: 'tegengehouden', formulier: 'verslag', bij: 'x'.repeat(101) }],
  ])('met %s erbij 400, en geen teller', async (_wat, body) => {
    const token = await api.token('u-fatima', ['consulent']);
    expect((await api.vraag('POST', '/gebruik', token, body)).status).toBe(400);
    expect(opslagen['vlietdorp']?.tellers).toEqual({});
  });
});
