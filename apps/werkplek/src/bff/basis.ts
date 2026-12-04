import { z } from 'zod';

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

/**
 * De reden van een 422 van een document toevoegen, herverdelen of overdragen (ADR-0028, aanvulling 2026-12-04): de
 * fout als vaste waarde in het veld `reden`, naast de zin in `message`. Het scherm leest de reden, nooit de zin.
 * Zonder leesbare reden een lege tekst.
 */
export async function redenVan422(antwoord: Response): Promise<string> {
  const lichaam = z.object({ reden: z.string() }).safeParse(await antwoord.json().catch(() => null));
  return lichaam.success ? lichaam.data.reden : '';
}

/** Een 503 omdat de melding even bezet is (ADR-0033, aanvulling 2026-11-14): na hoeveel seconden opnieuw. */
export function opnieuwNa(antwoord: Response): number | null {
  const waarde = Number.parseInt(antwoord.headers.get('retry-after') ?? '', 10);
  return Number.isFinite(waarde) && waarde >= 0 ? waarde : null;
}
