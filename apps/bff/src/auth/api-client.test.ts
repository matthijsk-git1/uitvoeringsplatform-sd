import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, it, vi } from 'vitest';
import { TIMEOUT_MS } from '../api-proxy/api-proxy.controller.js';
import { metVerzoeknummer } from '../log/verzoeknummer.js';
import { ApiClient } from './api-client.js';

afterEach(() => vi.restoreAllMocks());

// Een API die hangt, liet de werkplek op "Bezig met laden" staan tot nginx na een minuut opgaf (gevonden bij AUD-009).
it('vraagt wie er is ingelogd met dezelfde time-out als elk ander verzoek aan de API', async () => {
  const api = createServer(() => undefined).listen(0, '127.0.0.1');
  await new Promise((klaar) => api.once('listening', klaar));
  const echt = AbortSignal.timeout.bind(AbortSignal);
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => echt(20));

  const client = new ApiClient(`http://127.0.0.1:${(api.address() as AddressInfo).port}`);
  await expect(client.ik('token')).rejects.toMatchObject({ name: 'TimeoutError' });
  expect(timeout).toHaveBeenCalledExactlyOnceWith(TIMEOUT_MS);
  api.closeAllConnections();
  api.close();
});

// Het foutscherm toont het nummer van de BFF. Zonder deze kop geeft de API haar regels bij `/auth/ik` een ander nummer.
it('stuurt het nummer van het verzoek mee naar de API (AUD-009)', async () => {
  const ontvangen: unknown[] = [];
  const api = createServer((verzoek, antwoord) => {
    ontvangen.push([verzoek.headers['x-verzoeknummer'], verzoek.headers.authorization]);
    antwoord.setHeader('content-type', 'application/json');
    antwoord.end(JSON.stringify({ id: 'c-1', gemeente: 'vlietdorp', rollen: [] }));
  }).listen(0, '127.0.0.1');
  await new Promise((klaar) => api.once('listening', klaar));

  const client = new ApiClient(`http://127.0.0.1:${(api.address() as AddressInfo).port}`);
  await metVerzoeknummer('7K2M-Q9XD-4TWH', () => client.ik('token'));
  await client.ik('token');

  expect(ontvangen).toEqual([
    ['7K2M-Q9XD-4TWH', 'Bearer token'],
    [undefined, 'Bearer token'],
  ]);
  api.closeAllConnections();
  api.close();
});
