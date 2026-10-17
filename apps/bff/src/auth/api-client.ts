import { z } from 'zod';
import type { Api, Ik } from './poorten.js';

const ikSchema = z.object({ id: z.string(), gemeente: z.string(), rollen: z.array(z.string()) });

/** De API achter de BFF; het bearer-token komt uit de sessie, nooit uit de browser. */
export class ApiClient implements Api {
  constructor(private readonly apiUrl: string) {}

  async ik(accessToken: string): Promise<{ status: number; lichaam?: Ik }> {
    const antwoord = await fetch(`${this.apiUrl}/ik`, { headers: { authorization: `Bearer ${accessToken}` } });
    if (antwoord.status !== 200) return { status: antwoord.status };
    // Ook het antwoord van de eigen API valideren: Zod op elke grens.
    return { status: 200, lichaam: ikSchema.parse(await antwoord.json()) };
  }
}
