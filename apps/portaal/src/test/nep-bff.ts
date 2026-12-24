import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { gemeenten } from '../voorbeelden/gemeenten';
import { inwoner } from '../voorbeelden/ik';

// Een nep-BFF voor de componenttests: per methode en pad een antwoord. Alles gaat via de BFF van het portaal
// (ADR-0026); het portaal ziet nooit een token of een BSN. De gegevens zoals de BFF ze geeft komen uit
// `src/voorbeelden/`, dezelfde als in het schermenboek: de testinwoner Kees uit de tabel van de API (een persoon uit
// de testset van RvIG, B-030), zonder BSN.

/** Een antwoord, met zo nodig headers erbij (zoals `Retry-After` bij 503). */
export interface NepAntwoord {
  status: number;
  lichaam?: unknown;
  headers?: Record<string, string>;
}

/** Een promise houdt het antwoord tegen, om te toetsen wat er tijdens het laden staat. */
export type Route = (init?: RequestInit) => NepAntwoord | Promise<NepAntwoord>;

export interface Verzoek {
  methode: string;
  pad: string;
  headers: Headers;
  /** De body zoals verstuurd, of undefined zonder tekst als body. */
  lichaam?: string;
}

export interface NepBff {
  /** Per "METHODE /pad" (zonder zoekdeel) een antwoord; een pad zonder route geeft 404. */
  routes: Record<string, Route>;
  /** Elk verzoek van deze test, in volgorde. */
  verzoeken: Verzoek[];
  /** Er is een sessie: `GET /auth/ik` geeft de inwoner. */
  ingelogd(): void;
}

/**
 * Zet voor elke test een verse nep-BFF neer in plaats van `fetch`, met het adres op `/`, en ruimt na elke test op.
 * Aanroepen bovenin een testbestand; de beforeEach van een describe draait daarna. Standaard is er geen sessie en
 * kent de BFF de gemeenten.
 */
export function gebruikNepBff(): NepBff {
  const bff: NepBff = {
    routes: {},
    verzoeken: [],
    ingelogd() {
      bff.routes['GET /auth/ik'] = () => ({ status: 200, lichaam: inwoner });
    },
  };

  beforeEach(() => {
    bff.verzoeken = [];
    bff.routes = {
      'GET /auth/ik': () => ({ status: 401 }),
      'GET /auth/gemeenten': () => ({ status: 200, lichaam: gemeenten }),
    };
    vi.stubGlobal('fetch', async (pad: string, init?: RequestInit) => {
      const methode = init?.method ?? 'GET';
      bff.verzoeken.push({
        methode,
        pad,
        headers: new Headers(init?.headers),
        ...(typeof init?.body === 'string' ? { lichaam: init.body } : {}),
      });
      const route = bff.routes[`${methode} ${pad.split('?')[0]}`];
      if (!route) return new Response(null, { status: 404 });
      const { status, lichaam, headers } = await route(init);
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
