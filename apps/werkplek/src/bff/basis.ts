import type { z } from 'zod';

// De werkplek praat alleen met de BFF op dezelfde origin (ADR-0018). Cookies gaan vanzelf
// mee; tokens ziet de werkplek nooit. Elk antwoord wordt gevalideerd: Zod op elke grens.
// Per scherm een eigen bestand in deze map, met de schema's en de aanroepen van dat scherm;
// hier alleen wat ze delen.

/** Verplicht bij elk wijzigend verzoek; de BFF weigert anders (CSRF). */
export const CSRF = { 'X-Werkplek': '1' };

export class BffFout extends Error {
  constructor(readonly status: number) {
    super(`BFF antwoordde ${status}`);
    this.name = 'BffFout';
  }
}

export async function json<T>(antwoord: Response, schema: z.ZodType<T>): Promise<T> {
  if (!antwoord.ok) throw new BffFout(antwoord.status);
  return schema.parse(await antwoord.json());
}
