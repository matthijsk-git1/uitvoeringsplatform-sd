import { afterEach, describe, expect, it, vi } from 'vitest';
import { tweeOvergedragen } from '../voorbeelden/jeugd-overdragen';
import { drieOvergedragen } from '../voorbeelden/overdragen';
import { draagOver, jeugdwerkOvergedragenSchema, overgedragenSchema } from './overdragen';

// Het antwoord van overdragen noemt alleen het team, de nieuwe consulent en van elke overgedragen melding het ID en het zaaknummer
// (`Overgedragen` in apps/api/src/wmo-melding/application/werk-overdragen.ts; dreigingsmodel `verdelen.md`, I1). Het
// schema is `strict`: komt er in de API een veld bij, dan weigert de werkplek het antwoord in plaats van het stil weg
// te laten, en zegt het scherm dat het niet zeker is.

describe('het schema van overdragen', () => {
  it('precies team, consulent en meldingen', () => {
    expect(overgedragenSchema.parse(drieOvergedragen)).toEqual(drieOvergedragen);
  });

  it.each([
    ['een veld erbij', { ...drieOvergedragen, van: 'C-15' }],
    ['zonder meldingen', { team: 'noord', consulent: 'C-20' }],
    ['een melding zonder zaaknummer', { ...drieOvergedragen, meldingen: [{ id: 'M-2' }] }],
    [
      'een melding met een veld erbij',
      { ...drieOvergedragen, meldingen: [{ id: 'M-2', zaaknummer: '2026-000002', status: 'nieuw' }] },
    ],
  ])('%s: geweigerd', (_, antwoord) => {
    expect(overgedragenSchema.safeParse(antwoord).success).toBe(false);
  });

  it('bij Jeugd precies team, consulent en aanvragen', () => {
    expect(jeugdwerkOvergedragenSchema.parse(tweeOvergedragen)).toEqual(tweeOvergedragen);
    expect(jeugdwerkOvergedragenSchema.safeParse({ ...tweeOvergedragen, kind: 'x' }).success).toBe(false);
  });
});

describe('de aanroep', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** Zet een fetch neer die dit antwoord geeft, en geeft de verzoeken terug. */
  function antwoord(maak: () => Response | Promise<Response>) {
    const verzoeken: { pad: string; init: RequestInit | undefined }[] = [];
    vi.stubGlobal('fetch', async (pad: string, init?: RequestInit) => {
      verzoeken.push({ pad, init });
      return maak();
    });
    return verzoeken;
  }

  const GEDAAN = {
    soort: 'overgedragen',
    team: 'noord',
    consulent: 'C-20',
    zaken: ['2026-000002', '2026-000005', '2026-000008'],
  };
  const invoer = { van: 'C-15', naar: 'C-20', reden: 'afwezig', toelichting: '' };

  it('POST naar het team in het pad, met de CSRF-header en alleen wat is ingevuld', async () => {
    const verzoeken = antwoord(() => Response.json(drieOvergedragen));

    expect(await draagOver('Wmo', 'team/noord', invoer)).toEqual(GEDAAN);
    expect(verzoeken).toHaveLength(1);
    expect(verzoeken[0]?.pad).toBe('/api/teams/team%2Fnoord/overdragen');
    expect(verzoeken[0]?.init?.method).toBe('POST');
    expect(new Headers(verzoeken[0]?.init?.headers).get('X-Werkplek')).toBe('1');
    expect(JSON.parse(String(verzoeken[0]?.init?.body))).toEqual({ van: 'C-15', naar: 'C-20', reden: 'afwezig' });
  });

  it('een leeg veld gaat niet mee: de API zegt wat er ontbreekt', async () => {
    const verzoeken = antwoord(() => Response.json(drieOvergedragen));

    await draagOver('Wmo', 'noord', { van: '', naar: '', reden: '', toelichting: '   ' });
    expect(JSON.parse(String(verzoeken[0]?.init?.body))).toEqual({});
  });

  it('422: de reden als vaste waarde (ADR-0028, aanvulling 2026-12-04)', async () => {
    antwoord(() =>
      Response.json(
        {
          message: 'Ongeldige invoer: vorige consulent ontbreekt',
          error: 'Unprocessable Entity',
          statusCode: 422,
          reden: 'vorige consulent ontbreekt',
        },
        { status: 422 },
      ),
    );

    expect(await draagOver('Wmo', 'noord', invoer)).toEqual({ soort: 'ongeldig', reden: 'vorige consulent ontbreekt' });
  });

  it('422 met alleen een zin: de werkplek leest de zin niet, de reden is leeg', async () => {
    antwoord(() => Response.json({ message: 'Ongeldige invoer: vorige consulent ontbreekt' }, { status: 422 }));

    expect(await draagOver('Wmo', 'noord', invoer)).toEqual({ soort: 'ongeldig', reden: '' });
  });

  it('422 zonder leesbaar lichaam: een lege reden', async () => {
    antwoord(() => new Response('kapot', { status: 422 }));

    expect(await draagOver('Wmo', 'noord', invoer)).toEqual({ soort: 'ongeldig', reden: '' });
  });

  it.each([
    [403, { soort: 'geen teamleider' }],
    [404, { soort: 'niet gevonden' }],
    [401, { soort: 'sessie verlopen' }],
    [502, { soort: 'onzeker' }],
    [504, { soort: 'onzeker' }],
  ])('%i', async (status, verwacht) => {
    antwoord(() => new Response(null, { status }));

    expect(await draagOver('Wmo', 'noord', invoer)).toEqual(verwacht);
  });

  it.each([
    ['het team-ID', 'Ongeldig melding-ID', 'team'],
    ['het lichaam', 'Ongeldig verzoek', 'invoer'],
    ['iets anders', 'Iets nieuws', 'onbekend'],
  ])('400 op %s: vormfout, met de oorzaak uit de zin van de API', async (_, message, oorzaak) => {
    antwoord(() => Response.json({ message, error: 'Bad Request', statusCode: 400 }, { status: 400 }));

    expect(await draagOver('Wmo', 'noord', invoer)).toEqual({ soort: 'vormfout', oorzaak });
  });

  it('400 zonder leesbaar lichaam: vormfout, oorzaak onbekend', async () => {
    antwoord(() => new Response(null, { status: 400 }));

    expect(await draagOver('Wmo', 'noord', invoer)).toEqual({ soort: 'vormfout', oorzaak: 'onbekend' });
  });

  it('503: bezet, met Retry-After', async () => {
    antwoord(() => new Response(null, { status: 503, headers: { 'Retry-After': '2' } }));

    expect(await draagOver('Wmo', 'noord', invoer)).toEqual({ soort: 'bezet', opnieuwNa: 2 });
  });

  it('503 zonder Retry-After: bezet, zonder tijd', async () => {
    antwoord(() => new Response(null, { status: 503 }));

    expect(await draagOver('Wmo', 'noord', invoer)).toEqual({ soort: 'bezet', opnieuwNa: null });
  });

  it('geen antwoord: niet zeker', async () => {
    antwoord(() => Promise.reject(new TypeError('Failed to fetch')));

    expect(await draagOver('Wmo', 'noord', invoer)).toEqual({ soort: 'onzeker' });
  });

  it('200 met een antwoord dat niet past: niet zeker, want de API kan het gedaan hebben', async () => {
    antwoord(() => Response.json({ ...drieOvergedragen, van: 'C-15' }));

    expect(await draagOver('Wmo', 'noord', invoer)).toEqual({ soort: 'onzeker' });
  });

  it('een andere fout (500): gooit', async () => {
    antwoord(() => new Response(null, { status: 500 }));

    await expect(draagOver('Wmo', 'noord', invoer)).rejects.toThrow('BFF antwoordde 500');
  });

  it('bij Jeugd: naar het pad van Jeugd, met de aanvragen als zaken', async () => {
    const verzoeken = antwoord(() => Response.json(tweeOvergedragen));

    expect(await draagOver('Jeugd', 'jeugd', invoer)).toEqual({
      soort: 'overgedragen',
      team: 'jeugd',
      consulent: 'J-2',
      zaken: ['2026-000042', '2026-000043'],
    });
    expect(verzoeken[0]?.pad).toBe('/api/jeugd/teams/jeugd/overdragen');
  });

  it('bij Jeugd: 400 op het team-ID heeft een andere zin', async () => {
    antwoord(() => Response.json({ message: 'Ongeldig nummer' }, { status: 400 }));

    expect(await draagOver('Jeugd', 'jeugd', invoer)).toEqual({ soort: 'vormfout', oorzaak: 'team' });
  });
});
