import { z } from 'zod';
import { BffFout, CSRF, opnieuwNa, redenVan422 } from './basis';
import { ONZEKER, verstuur } from './documentinhoud';
import { jeugdaanvraagPad } from './jeugd';

// Een handeling van de jeugdconsulent op een eigen aanvraag (R-039, R-040 en R-042 van jeugd). Elke route weigert op
// dezelfde manier: 404 als ze niet (meer) van jou is, 409 en 422 met een vaste `reden`, 503 als ze even bezet is.

export type Jeugdhandeling<T> =
  | { soort: 'gedaan'; antwoord: T }
  | { soort: 'niet gevonden' }
  /** De stand van de aanvraag past niet (409), zoals `nog niet opgepakt`. */
  | { soort: 'past niet'; reden: string }
  /** Een invoerfout (422). */
  | { soort: 'ongeldig'; reden: string }
  | { soort: 'bezet'; opnieuwNa: number | null }
  /** Geen duidelijk antwoord: de API kan het wel gedaan hebben. */
  | { soort: 'onzeker' };

/** Stuurt de handeling. Een weigering die het scherm niet apart noemt, gooit `BffFout`. */
export async function stuurHandeling<T>(
  methode: 'POST' | 'PUT',
  pad: string,
  lichaam: object | undefined,
  schema: z.ZodType<T>,
): Promise<Jeugdhandeling<T>> {
  const antwoord = await verstuur(pad, {
    method: methode,
    headers: lichaam === undefined ? CSRF : { ...CSRF, 'content-type': 'application/json' },
    ...(lichaam === undefined ? {} : { body: JSON.stringify(lichaam) }),
  });
  if (antwoord === undefined || ONZEKER.includes(antwoord.status)) return { soort: 'onzeker' };
  if (antwoord.status === 404) return { soort: 'niet gevonden' };
  if (antwoord.status === 409) return { soort: 'past niet', reden: await redenVan422(antwoord) };
  if (antwoord.status === 422) return { soort: 'ongeldig', reden: await redenVan422(antwoord) };
  if (antwoord.status === 503) return { soort: 'bezet', opnieuwNa: opnieuwNa(antwoord) };
  if (!antwoord.ok) throw new BffFout(antwoord.status);
  const gelezen = schema.safeParse(await antwoord.json().catch(() => null));
  return gelezen.success ? { soort: 'gedaan', antwoord: gelezen.data } : { soort: 'onzeker' };
}

const andereOuderSchema = z.object({ id: z.string(), uitkomst: z.string() }).strict();
const blokkadeSchema = z.object({ id: z.string(), geblokkeerd: z.boolean() }).strict();

/** Legt vast wat er over de andere ouder met gezag bekend is (R-040); de laatste vastlegging telt. */
export const legAndereOuderVast = (
  aanvraag: string,
  invoer: { uitkomst: string; dag: string; manier: string },
): Promise<Jeugdhandeling<unknown>> =>
  stuurHandeling('POST', `${jeugdaanvraagPad(aanvraag)}/andere-ouder`, invoer, andereOuderSchema);

/** De aanvrager mag vanaf het volgende verzoek niets meer voor dit kind (R-039). */
export const blokkeer = (aanvraag: string, reden: string): Promise<Jeugdhandeling<unknown>> =>
  stuurHandeling('POST', `${jeugdaanvraagPad(aanvraag)}/blokkade`, { reden }, blokkadeSchema);

/** Daarna beslist de gezagsbron weer. */
export const hefBlokkadeOp = (aanvraag: string): Promise<Jeugdhandeling<unknown>> =>
  stuurHandeling('POST', `${jeugdaanvraagPad(aanvraag)}/blokkade/opheffen`, undefined, blokkadeSchema);
