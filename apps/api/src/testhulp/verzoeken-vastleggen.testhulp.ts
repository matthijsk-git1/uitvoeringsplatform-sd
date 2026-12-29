import { subscribe } from 'node:diagnostics_channel';
import { appendFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { decodeJwt } from 'jose';
import { inject } from 'vitest';
import { TELT_NIET, type Verzoek } from './routecontrole.testhulp.js';

// Draait vóór elk testbestand (setupFiles): schrijft elk verzoek aan een server in de test op, voor de controle na afloop
// (routecontrole-na-afloop.testhulp.ts). Alleen methode, pad, status en gemeente. Node meldt elk antwoord zelf op dit kanaal.

const bestand = join(inject('verzoekenmap'), `${process.pid}-${crypto.randomUUID()}.jsonl`);

function realmVan(verzoek: IncomingMessage): string | null {
  try {
    return (
      decodeJwt(verzoek.headers.authorization?.replace('Bearer ', '') ?? '')
        .iss?.split('/')
        .at(-1) ?? null
    );
  } catch {
    return null;
  }
}

subscribe('http.server.response.finish', (bericht) => {
  const { request, response } = bericht as { request: IncomingMessage; response: ServerResponse };
  if (request.headers[TELT_NIET] !== undefined) return;
  // Express past `url` onderweg aan; `originalUrl` is wat er binnenkwam.
  const url = (request as { originalUrl?: string }).originalUrl ?? request.url ?? '';
  const verzoek: Verzoek = {
    methode: request.method ?? '',
    pad: url.split('?')[0] ?? '',
    status: response.statusCode,
    realm: realmVan(request),
  };
  appendFileSync(bestand, `${JSON.stringify(verzoek)}\n`);
});
