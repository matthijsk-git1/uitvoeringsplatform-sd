import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import type { Ik } from '../bff/ik';
import { gemeenten } from '../voorbeelden/gemeenten';
import { consulent } from '../voorbeelden/ik';

// Een nep-BFF voor de componenttests: per methode en pad een antwoord. Alles gaat via de BFF (ADR-0018);
// de werkplek ziet nooit een token. De antwoorden komen uit `src/voorbeelden/`, dezelfde gegevens die het
// schermenboek gebruikt.

/** Een antwoord; `headers` naast `content-type`, zoals `retry-after` bij een 503. */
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
  /** Er is een sessie: `GET /auth/ik` geeft deze gebruiker. */
  ingelogd(ik?: Ik): void;
}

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
    ingelogd(ik = consulent) {
      bff.routes['GET /auth/ik'] = ok(ik);
    },
  };

  beforeEach(() => {
    bff.verzoeken = [];
    bff.routes = {
      'GET /auth/ik': () => ({ status: 401 }),
      'GET /auth/gemeenten': ok(gemeenten),
    };
    vi.stubGlobal('fetch', async (pad: string, init?: RequestInit) => {
      const methode = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
      bff.verzoeken.push({
        methode,
        pad,
        headers: new Headers(init?.headers),
        ...(body === undefined ? {} : { body }),
      });
      const route = bff.routes[`${methode} ${pad.split('?')[0]}`];
      if (!route) return new Response(null, { status: 404 });
      const { status, lichaam, headers } = route(init);
      return new Response(lichaam === undefined ? null : JSON.stringify(lichaam), {
        status,
        headers: { 'content-type': 'application/json', ...headers },
      });
    });
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  return bff;
}
