import { z } from 'zod';
import { TIMEOUT_MS } from '../api-proxy/api-proxy.controller.js';
import { huidigVerzoek, VERZOEKKOP } from '../log/verzoeknummer.js';
import type { Api, Ik } from './poorten.js';

const ikSchema = z.object({ id: z.string(), gemeente: z.string(), rollen: z.array(z.string()) });

/** De API achter de BFF; het bearer-token komt uit de sessie, nooit uit de browser. */
export class ApiClient implements Api {
  constructor(private readonly apiUrl: string) {}

  async ik(accessToken: string): Promise<{ status: number; lichaam?: Ik }> {
    const headers = new Headers({ authorization: `Bearer ${accessToken}` });
    const nummer = huidigVerzoek();
    if (nummer !== undefined) headers.set(VERZOEKKOP, nummer);
    // Hangt de API, dan een fout na tien seconden, zoals bij `/api/*`.
    const antwoord = await fetch(`${this.apiUrl}/ik`, {
      headers,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (antwoord.status !== 200) return { status: antwoord.status };
    // Ook het antwoord van de eigen API valideren: Zod op elke grens.
    return { status: 200, lichaam: ikSchema.parse(await antwoord.json()) };
  }
}
