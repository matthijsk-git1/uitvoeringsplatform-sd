import { z } from 'zod';
import { BffFout, CSRF, opnieuwNa, redenVan422 } from './basis';
import { haal } from '../sessie';

// Herverdelen of toewijzen door de teamleider (R-010, R-022; ADR-0027; `POST /api/meldingen/:id/herverdelen`). Eén
// aanroep met `van` (bij wie de melding lag toen de lijst werd opgehaald, of null; besluit 11, ADR-0027 aanvulling
// 2026-12-06), `naar`, `reden` en `toelichting`. Het scherm toetst de invoer niet zelf (plan herverdelen, beslispunt
// D): een leeg veld gaat niet mee, en de API zegt met 422 wat er ontbreekt, met een auditregel `herverdelen
// geweigerd`. Zo staat de regel op één plek, en komt ook een poging zonder reden in de audit.

/** De redenen die de API kent (`HERVERDEELREDENEN` in apps/api/src/herverdeling/domain/reden.ts, C-R05). */
export const HERVERDEELREDENEN = ['afwezig', 'uit dienst', 'te hoge belasting', 'anders'] as const;

/** Het antwoord: alleen het ID van de melding en van de nieuwe consulent (dreigingsmodel `verdelen.md`, I1). */
export const herverdeeldSchema = z.object({ melding: z.string(), consulent: z.string() }).strict();

export type Herverdeeld = z.infer<typeof herverdeeldSchema>;

/** Bij wie de zaak nu ligt: bij de Wmo een melding, bij Jeugd een aanvraag. */
export interface TeVerdelenZaak {
  id: string;
  team: string;
  toegewezenAan: string | null;
}

export interface Herverdeelinvoer {
  /** Het interne ID van de consulent bij wie de melding lag in de lijst die het scherm toonde, of null (niemand). */
  van: string | null;
  /** Het interne ID van de consulent, of leeg. */
  naar: string;
  /** Een van de redenen, of leeg. */
  reden: string;
  toelichting: string;
}

export type Herverdeling =
  | { soort: 'herverdeeld'; consulent: string }
  /** Geen teamleider van het team, de melding bestaat niet, of de consulent zit niet in het team (404, GC-046). */
  | { soort: 'niet gevonden' }
  /**
   * Een invoerfout (422, GC-045); `reden` is de fout als vaste waarde, zoals `reden ontbreekt` (ADR-0028, aanvulling
   * 2026-12-04), of leeg.
   */
  | { soort: 'ongeldig'; reden: string }
  /** De melding ligt intussen bij een ander dan de lijst liet zien (409 `toewijzing veranderd`, besluit 11). */
  | { soort: 'veranderd' }
  /** Een verzoek dat niet de vorm heeft, zoals een toelichting van duizenden tekens (400, zonder auditregel). */
  | { soort: 'vormfout' }
  /** De melding of het team is even bezet (503, ADR-0033): na hoeveel seconden opnieuw. */
  | { soort: 'bezet'; opnieuwNa: number | null }
  /** Geen duidelijk antwoord (502, 504, de verbinding viel weg): de API kan het wel gedaan hebben. */
  | { soort: 'onzeker' };

const ONZEKER = [502, 504];

/** Alleen wat is ingevuld; een leeg veld laat de API zeggen wat er ontbreekt (beslispunt D). */
function lichaam({ van, naar, reden, toelichting }: Herverdeelinvoer): Record<string, string | null> {
  return {
    // Altijd mee, ook null: de API eist het veld (besluit 11).
    van,
    ...(naar === '' ? {} : { naar }),
    ...(reden === '' ? {} : { reden }),
    ...(toelichting.trim() === '' ? {} : { toelichting }),
  };
}

/** Herverdeelt de melding, of wijst een melding zonder consulent toe. */
export const herverdeel = (melding: string, invoer: Herverdeelinvoer): Promise<Herverdeling> =>
  stuurToewijzing(`/api/meldingen/${encodeURIComponent(melding)}/herverdelen`, invoer, herverdeeldSchema);

/**
 * Stuurt een toewijzing naar deze route. De routes van de Wmo en van Jeugd (`./jeugd.ts`) vragen dezelfde velden en
 * weigeren op dezelfde manier. Een weigering die het scherm niet apart noemt, gooit `BffFout`.
 */
export async function stuurToewijzing(
  pad: string,
  invoer: Herverdeelinvoer,
  schema: z.ZodType<{ consulent: string }>,
): Promise<Herverdeling> {
  let antwoord: Response;
  try {
    antwoord = await haal(pad, {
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
  if (antwoord.status === 409) return { soort: 'veranderd' };
  if (antwoord.status === 503) return { soort: 'bezet', opnieuwNa: opnieuwNa(antwoord) };
  if (antwoord.status === 422) return { soort: 'ongeldig', reden: await redenVan422(antwoord) };
  if (!antwoord.ok) throw new BffFout(antwoord.status);
  const herverdeeld = schema.safeParse(await antwoord.json().catch(() => null));
  // Geslaagd, maar niet te lezen: de API deed het wel; het scherm zegt dat het niet zeker is en laadt de lijst.
  return herverdeeld.success ? { soort: 'herverdeeld', consulent: herverdeeld.data.consulent } : { soort: 'onzeker' };
}
