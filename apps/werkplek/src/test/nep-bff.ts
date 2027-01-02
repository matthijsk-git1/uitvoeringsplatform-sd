import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, expect, vi } from 'vitest';
import type { Ik } from '../bff/ik';
import { plekVan } from '../gebruik';
import { gemeenten } from '../voorbeelden/gemeenten';
import { consulent } from '../voorbeelden/ik';
import { kai, kaiNaVerwijzing } from '../voorbeelden/jeugdzaakkop';
import { inOnderzoek } from '../voorbeelden/zaakkop';

// Een nep-BFF voor de componenttests: per methode en pad een antwoord. Alles gaat via de BFF (ADR-0018);
// de werkplek ziet nooit een token. De antwoorden komen uit `src/voorbeelden/`, dezelfde gegevens die het
// schermenboek gebruikt.

/** Een antwoord, met zo nodig headers erbij (zoals `Retry-After` bij 503). */
export type Route = (init?: RequestInit) => { status: number; lichaam?: unknown; headers?: Record<string, string> };

export interface Verzoek {
  methode: string;
  pad: string;
  headers: Headers;
  /** De body als JSON, of undefined zonder body. */
  body?: unknown;
}

export interface NepBff {
  /** Per "METHODE /pad" (zonder zoekdeel) een antwoord; een pad zonder route geeft 404. */
  routes: Record<string, Route>;
  /** Elk verzoek van deze test, in volgorde. */
  verzoeken: Verzoek[];
  /** Of de gemeente telt welke schermen gebruikt worden (R-087); standaard niet. */
  telt: boolean;
  /** Wat de werkplek daarvoor stuurde, in volgorde; het staat niet bij `verzoeken`. */
  geteld: unknown[];
  /** Er is een sessie: `GET /auth/ik` geeft deze gebruiker. */
  ingelogd(ik?: Ik): void;
}

/** Een `GET` onder een zaak geeft ook de kop (`zaakkop`); de voorbeelden van het verslag, de beoordeling en het besluit niet. */
const KOPPEN: readonly [RegExp, unknown][] = [
  [/^\/api\/meldingen\/[^/]+\/(verslag|documenten|beschikking)$/, inOnderzoek],
  [/^\/api\/jeugd\/aanvragen\/[^/]+\/(beoordeling|documenten|besluit)$/, kai],
  [/^\/api\/jeugd\/aanvragen\/[^/]+\/verwijzing$/, kaiNaVerwijzing],
];
function metZaakkop(methode: string, pad: string, lichaam: unknown): unknown {
  const kop = methode === 'GET' && KOPPEN.find(([vorm]) => vorm.test(pad))?.[1];
  return kop && typeof lichaam === 'object' ? { zaakkop: kop, ...lichaam } : lichaam;
}

/** Een weigering met een vaste reden, zoals de API die geeft bij een 409 en een 422. */
export const geweigerd =
  (status: 409 | 422, reden: string): Route =>
  () => ({ status, lichaam: { message: reden, error: 'Geweigerd', statusCode: status, reden } });

/**
 * Een route die altijd 200 met dit lichaam geeft, bij elke aanroep een eigen kopie: een test die het antwoord
 * verandert, verandert het gedeelde voorbeeld niet.
 */
export const ok =
  (lichaam: unknown): Route =>
  () => ({ status: 200, lichaam: structuredClone(lichaam) });

/**
 * Zet voor elke test een verse nep-BFF neer in plaats van `fetch`, met het adres op `/`, en ruimt na elke
 * test op. Aanroepen bovenin een testbestand; de beforeEach van een describe draait daarna. Standaard is er
 * geen sessie en kent de BFF de gemeenten.
 */
export function gebruikNepBff(): NepBff {
  const bff: NepBff = {
    routes: {},
    verzoeken: [],
    telt: false,
    geteld: [],
    ingelogd(ik = consulent) {
      bff.routes['GET /auth/ik'] = ok(ik);
    },
  };

  beforeEach(() => {
    bff.verzoeken = [];
    bff.telt = false;
    bff.geteld = [];
    bff.routes = {
      'GET /auth/ik': () => ({ status: 401 }),
      'GET /auth/gemeenten': ok(gemeenten),
      // De teamlijst van Jeugd vraagt er altijd om; bijna altijd zijn ze er niet (R-110 van jeugd).
      'GET /api/jeugd/verzoeken-zonder-zaak': ok([]),
    };
    vi.stubGlobal('fetch', async (pad: string, init?: RequestInit) => {
      const methode = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
      if (pad === '/api/gebruik') {
        if (methode === 'GET') return Response.json({ tellen: bff.telt });
        bff.geteld.push(body);
        return new Response(null, { status: 204 });
      }
      bff.verzoeken.push({
        methode,
        pad,
        headers: new Headers(init?.headers),
        ...(body === undefined ? {} : { body }),
      });
      const kaalPad = pad.split('?')[0] ?? pad;
      const route = bff.routes[`${methode} ${kaalPad}`];
      if (!route) return new Response(null, { status: 404 });
      const { status, lichaam, headers } = route(init);
      return new Response(
        lichaam === undefined ? null : JSON.stringify(status === 200 ? metZaakkop(methode, kaalPad, lichaam) : lichaam),
        {
          status,
          headers: { 'content-type': 'application/json', ...headers },
        },
      );
    });
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    // Een nieuw veld in een formulier dat meetelt, hoort ook in de lijst van `gebruik.ts` (R-087): anders weet niemand dat iemand daar stopte.
    const velden = [...document.querySelectorAll('[data-formulier] :is(input, select, textarea)')];
    const zonderOnderdeel = velden
      .filter((veld) => plekVan(veld)?.onderdeel === undefined)
      .map((veld) => veld.outerHTML);
    cleanup();
    vi.unstubAllGlobals();
    expect(zonderOnderdeel).toEqual([]);
  });

  return bff;
}
