import { z } from 'zod';
import { BffFout, CSRF } from './basis';

// Herverdelen of toewijzen door de teamleider (R-010, R-022; ADR-0027; `POST /api/meldingen/:id/herverdelen`). Eén
// aanroep met `naar`, `reden` en `toelichting`. Het scherm toetst de invoer niet zelf (plan herverdelen, beslispunt
// D): een leeg veld gaat niet mee, en de API zegt met 422 wat er ontbreekt, met een auditregel `herverdelen
// geweigerd`. Zo staat de regel op één plek, en komt ook een poging zonder reden in de audit.

/** De redenen die de API kent (`HERVERDEELREDENEN` in apps/api/src/wmo-melding/domain/herverdelen.ts, C-R05). */
export const HERVERDEELREDENEN = ['afwezig', 'uit dienst', 'te hoge belasting', 'anders'] as const;

/** Het antwoord: alleen het ID van de melding en van de nieuwe consulent (dreigingsmodel `verdelen.md`, I1). */
export const herverdeeldSchema = z.object({ melding: z.string(), consulent: z.string() }).strict();

export type Herverdeeld = z.infer<typeof herverdeeldSchema>;

export interface Herverdeelinvoer {
  /** Het interne ID van de consulent, of leeg. */
  naar: string;
  /** Een van de redenen, of leeg. */
  reden: string;
  toelichting: string;
}

export type Herverdeling =
  | { soort: 'herverdeeld'; herverdeeld: Herverdeeld }
  /** Geen teamleider van het team, de melding bestaat niet, of de consulent zit niet in het team (404, GC-046). */
  | { soort: 'niet gevonden' }
  /** Een invoerfout (422, GC-045); `fout` is wat de API noemt, zonder voorvoegsel, zoals `reden ontbreekt`. */
  | { soort: 'ongeldig'; fout: string }
  /** Een verzoek dat niet de vorm heeft, zoals een toelichting van duizenden tekens (400, zonder auditregel). */
  | { soort: 'vormfout' }
  /** De melding of het team is even bezet (503, ADR-0033): na hoeveel seconden opnieuw. */
  | { soort: 'bezet'; opnieuwNa: number | null }
  /** Geen duidelijk antwoord (502, 504, de verbinding viel weg): de API kan het wel gedaan hebben. */
  | { soort: 'onzeker' };

/** Wat de API zegt bij een 422: `Ongeldige invoer: <fout>`. */
const weigeringSchema = z.object({ message: z.string() });

const ONZEKER = [502, 504];

function opnieuwNa(antwoord: Response): number | null {
  const waarde = Number.parseInt(antwoord.headers.get('retry-after') ?? '', 10);
  return Number.isFinite(waarde) && waarde >= 0 ? waarde : null;
}

/** Alleen wat is ingevuld; een leeg veld laat de API zeggen wat er ontbreekt (beslispunt D). */
function lichaam({ naar, reden, toelichting }: Herverdeelinvoer): Record<string, string> {
  return {
    ...(naar === '' ? {} : { naar }),
    ...(reden === '' ? {} : { reden }),
    ...(toelichting.trim() === '' ? {} : { toelichting }),
  };
}

/**
 * Herverdeelt de melding, of wijst een melding zonder consulent toe. Een weigering die het scherm niet apart noemt,
 * gooit `BffFout`.
 */
export async function herverdeel(melding: string, invoer: Herverdeelinvoer): Promise<Herverdeling> {
  let antwoord: Response;
  try {
    antwoord = await fetch(`/api/meldingen/${encodeURIComponent(melding)}/herverdelen`, {
      method: 'POST',
      headers: { ...CSRF, 'content-type': 'application/json' },
      body: JSON.stringify(lichaam(invoer)),
    });
  } catch {
    return { soort: 'onzeker' };
  }
  if (ONZEKER.includes(antwoord.status)) return { soort: 'onzeker' };
  if (antwoord.status === 404) return { soort: 'niet gevonden' };
  if (antwoord.status === 400) return { soort: 'vormfout' };
  if (antwoord.status === 503) return { soort: 'bezet', opnieuwNa: opnieuwNa(antwoord) };
  if (antwoord.status === 422) {
    const weigering = weigeringSchema.safeParse(await antwoord.json().catch(() => null));
    return {
      soort: 'ongeldig',
      fout: weigering.success ? weigering.data.message.replace(/^Ongeldige invoer: /, '') : '',
    };
  }
  if (!antwoord.ok) throw new BffFout(antwoord.status);
  const herverdeeld = herverdeeldSchema.safeParse(await antwoord.json().catch(() => null));
  // Geslaagd, maar niet te lezen: de API deed het wel; het scherm zegt dat het niet zeker is en laadt de lijst.
  return herverdeeld.success ? { soort: 'herverdeeld', herverdeeld: herverdeeld.data } : { soort: 'onzeker' };
}
