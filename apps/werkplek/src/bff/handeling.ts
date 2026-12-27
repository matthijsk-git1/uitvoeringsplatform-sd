import { z } from 'zod';
import { BffFout, CSRF, opnieuwNa, redenVan422 } from './basis';
import { ONZEKER, verstuur } from './documentinhoud';

// Een handeling die de API doet of met een vaste reden weigert. Voor de routes van Jeugd (`./jeugdhandeling.ts`) en voor afwezigheid
// (`./afwezigheid.ts`); welk pad en welk schema, zegt het domein.

export type Handeling<T> =
  | { soort: 'gedaan'; antwoord: T }
  | { soort: 'niet gevonden' }
  /** De stand past niet (409), zoals `nog niet opgepakt`. */
  | { soort: 'past niet'; reden: string }
  /** Het kan zo niet (422), zoals een invoerfout; `ontbreekt` alleen bij `onvolledig`. */
  | { soort: 'ongeldig'; reden: string; ontbreekt: readonly string[] }
  | { soort: 'bezet'; opnieuwNa: number | null }
  /** Geen duidelijk antwoord: de API kan het wel gedaan hebben. */
  | { soort: 'onzeker' };

const ontbreektSchema = z.object({ ontbreekt: z.array(z.string()) });

/** Stuurt de handeling. Een weigering die het scherm niet apart noemt, gooit `BffFout`. */
export async function stuurHandeling<T>(
  methode: 'POST' | 'PUT',
  pad: string,
  lichaam: object | undefined,
  schema: z.ZodType<T>,
): Promise<Handeling<T>> {
  const antwoord = await verstuur(pad, {
    method: methode,
    headers: lichaam === undefined ? CSRF : { ...CSRF, 'content-type': 'application/json' },
    ...(lichaam === undefined ? {} : { body: JSON.stringify(lichaam) }),
  });
  if (antwoord === undefined || ONZEKER.includes(antwoord.status)) return { soort: 'onzeker' };
  if (antwoord.status === 404) return { soort: 'niet gevonden' };
  if (antwoord.status === 409) return { soort: 'past niet', reden: await redenVan422(antwoord) };
  if (antwoord.status === 422) {
    const ontbreekt = ontbreektSchema.safeParse(
      await antwoord
        .clone()
        .json()
        .catch(() => null),
    );
    return {
      soort: 'ongeldig',
      reden: await redenVan422(antwoord),
      ontbreekt: ontbreekt.success ? ontbreekt.data.ontbreekt : [],
    };
  }
  if (antwoord.status === 503) return { soort: 'bezet', opnieuwNa: opnieuwNa(antwoord) };
  if (!antwoord.ok) throw new BffFout(antwoord.status);
  const gelezen = schema.safeParse(await antwoord.json().catch(() => null));
  return gelezen.success ? { soort: 'gedaan', antwoord: gelezen.data } : { soort: 'onzeker' };
}
