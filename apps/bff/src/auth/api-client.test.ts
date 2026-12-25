import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, it, vi } from 'vitest';
import { TIMEOUT_MS } from '../api-proxy/api-proxy.controller.js';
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
