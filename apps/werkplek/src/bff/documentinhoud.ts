import type { z } from 'zod';
import { BffFout, CSRF, json, opnieuwNa, redenVan422 } from './basis';
import { haal } from '../sessie';

// Een document versturen en vrijgeven (ADR-0030), hetzelfde bij een melding van de Wmo (`./documenten.ts`) en een aanvraag
// voor jeugdhulp (`./jeugddocumenten.ts`): de grenzen aan de inhoud, de grote body en wat een weigering betekent. De route,
// de velden en het schema geeft het domein mee.

export const MEDIATYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export type Mediatype = (typeof MEDIATYPES)[number];

/** De grens van de API, hier alleen om vooraf te helpen; de API beslist. */
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

/**
 * Het antwoord zegt niet of de API het deed: de BFF brak het verzoek af na zijn timeout (504) of bereikte de API
 * niet goed (502), de verbinding viel weg, of een geslaagd antwoord was niet te lezen. De API kan dan wel klaar zijn:
 * object, document en auditregel. Het scherm zegt dat het niet zeker is en haalt de lijst opnieuw (review PR #241,
 * M1). Elke andere weigering is zeker: de API schrijft het document en de vrijgave in één transactie.
 */
export const ONZEKER: readonly number[] = [502, 504];

/** Een POST waarvan de uitkomst niet zeker is als de verbinding wegvalt: `undefined` in plaats van een fout. */
export async function verstuur(adres: string, init: RequestInit): Promise<Response | undefined> {
  try {
    return await haal(adres, init);
  } catch {
    return undefined;
  }
}

/** Een geslaagd antwoord door het schema; niet te lezen is niet zeker, want de API deed het wel. */
async function geslaagd<D>(antwoord: Response, schema: z.ZodType<D>): Promise<D | undefined> {
  try {
    return await json(antwoord, schema);
  } catch {
    return undefined;
  }
}

/** Een bestand als base64, in stukken: een groot bestand in één keer laat de stack overlopen. */
export function alsBase64(bytes: Uint8Array): string {
  let tekens = '';
  for (let i = 0; i < bytes.length; i += 0x8000) tekens += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(tekens);
}

export type Toevoeging<D> =
  | { soort: 'toegevoegd'; document: D }
  | { soort: 'niet gevonden' }
  /** De BFF of nginx weigert de body (413). */
  | { soort: 'te groot' }
  /**
   * De API toetst de velden en de inhoud (422); `reden` is de eis die niet gehaald is, als vaste waarde (ADR-0028,
   * aanvulling 2026-12-04), of leeg.
   */
  | { soort: 'ongeldig'; reden: string }
  /** Met deze sleutel is al een ander document ontvangen (409, ADR-0046). */
  | { soort: 'al ontvangen' }
  | { soort: 'bezet'; opnieuwNa: number | null }
  | { soort: 'onzeker' };

/** Voegt een document toe. Een weigering die zeker is en die het scherm niet apart noemt, gooit `BffFout`. */
export async function voegToe<D>(
  adres: string,
  velden: Readonly<Record<string, string>>,
  schema: z.ZodType<D>,
): Promise<Toevoeging<D>> {
  const antwoord = await verstuur(adres, {
    method: 'POST',
    headers: { ...CSRF, 'content-type': 'application/json' },
    body: JSON.stringify(velden),
  });
  if (antwoord === undefined || ONZEKER.includes(antwoord.status)) return { soort: 'onzeker' };
  if (antwoord.status === 404) return { soort: 'niet gevonden' };
  if (antwoord.status === 409 && (await redenVan422(antwoord)) === 'al ontvangen') return { soort: 'al ontvangen' };
  if (antwoord.status === 413) return { soort: 'te groot' };
  if (antwoord.status === 503) return { soort: 'bezet', opnieuwNa: opnieuwNa(antwoord) };
  if (antwoord.status === 422) return { soort: 'ongeldig', reden: await redenVan422(antwoord) };
  if (antwoord.status !== 201) throw new BffFout(antwoord.status);
  const document = await geslaagd(antwoord, schema);
  return document ? { soort: 'toegevoegd', document } : { soort: 'onzeker' };
}

export type Vrijgave<D> =
  | { soort: 'vrijgegeven'; document: D }
  | { soort: 'al vrijgegeven' }
  /** De zaak is na een herverdeling nog niet opgepakt (409; alleen bij Jeugd). */
  | { soort: 'nog niet opgepakt' }
  | { soort: 'niet gevonden' }
  | { soort: 'bezet'; opnieuwNa: number | null }
  | { soort: 'onzeker' };

/**
 * Geeft het document op dit adres vrij; kan niet terug. Een weigering die zeker is en die het scherm niet apart noemt,
 * gooit `BffFout`.
 */
export async function geefVrij<D>(adres: string, schema: z.ZodType<D>): Promise<Vrijgave<D>> {
  const antwoord = await verstuur(`${adres}/vrijgeven`, { method: 'POST', headers: CSRF });
  if (antwoord === undefined || ONZEKER.includes(antwoord.status)) return { soort: 'onzeker' };
  if (antwoord.status === 409) {
    const reden = await redenVan422(antwoord);
    return { soort: reden === 'nog niet opgepakt' ? reden : 'al vrijgegeven' };
  }
  if (antwoord.status === 404) return { soort: 'niet gevonden' };
  if (antwoord.status === 503) return { soort: 'bezet', opnieuwNa: opnieuwNa(antwoord) };
  if (!antwoord.ok) throw new BffFout(antwoord.status);
  const vrijgegeven = await geslaagd(antwoord, schema);
  return vrijgegeven ? { soort: 'vrijgegeven', document: vrijgegeven } : { soort: 'onzeker' };
}
