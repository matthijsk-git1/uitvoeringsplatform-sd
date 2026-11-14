import { z } from 'zod';
import { BffFout, CSRF, opnieuwNa } from './basis';

// Werk overdragen door de teamleider (T3; R-010, R-022; ADR-0027; `POST /api/teams/:team/overdragen`). Eén aanroep
// met `van`, `naar`, `reden` en `toelichting`; alles van `van` in het team wat niet is afgerond, gaat over, alles of
// niets (C-R06). Het scherm toetst de invoer niet zelf (plan herverdelen en overdragen, beslispunt D): een leeg veld
// gaat niet mee, en de API zegt met 422 wat er ontbreekt, met een auditregel `overdragen geweigerd` op het team.

/**
 * Het antwoord: alleen ID's, van het team, de nieuwe consulent en de overgedragen meldingen op volgorde van ID
 * (`Overgedragen` in apps/api/src/wmo-melding/application/werk-overdragen.ts; dreigingsmodel `verdelen.md`, I1).
 * `strict`: een veld erbij is een antwoord dat het scherm niet kent.
 */
export const overgedragenSchema = z
  .object({ team: z.string(), consulent: z.string(), meldingen: z.array(z.string()) })
  .strict();

export type Overgedragen = z.infer<typeof overgedragenSchema>;

export interface Overdrachtinvoer {
  /** Het interne ID van de consulent van wie het werk overgaat, of leeg. */
  van: string;
  /** Het interne ID van de consulent die het werk krijgt, of leeg. */
  naar: string;
  /** Een van de redenen (`HERVERDEELREDENEN`), of leeg. */
  reden: string;
  toelichting: string;
}

export type Overdracht =
  | { soort: 'overgedragen'; overgedragen: Overgedragen }
  /** Zonder de rol teamleider (403, zonder auditregel). */
  | { soort: 'geen teamleider' }
  /** Geen teamleider van dit team, of de nieuwe consulent is geen consulent in het team (404, met een auditregel). */
  | { soort: 'niet gevonden' }
  /** Een invoerfout (422); `fout` is wat de API noemt, zonder voorvoegsel, zoals `reden ontbreekt`. */
  | { soort: 'ongeldig'; fout: string }
  /**
   * Een verzoek dat niet de vorm heeft (400, zonder auditregel): het team-ID in het pad (alleen letters, cijfers en
   * streepjes), het lichaam (zoals een toelichting van duizenden tekens), of een zin die de werkplek niet kent.
   */
  | { soort: 'vormfout'; oorzaak: 'team' | 'invoer' | 'onbekend' }
  /** De sessie bij de BFF is verlopen (401): er ging niets naar de API. */
  | { soort: 'sessie verlopen' }
  /** Het team is even bezet (503, ADR-0033): na hoeveel seconden opnieuw. Alles of niets, dus niets overgedragen. */
  | { soort: 'bezet'; opnieuwNa: number | null }
  /** Geen duidelijk antwoord (502, 504, de verbinding viel weg, of onleesbaar): de API kan het wel gedaan hebben. */
  | { soort: 'onzeker' };

/** Wat de API zegt bij een 422: `Ongeldige invoer: <fout>` (`OngeldigeInvoer` in melding-herverdelen.ts). */
const weigeringSchema = z.object({ message: z.string() });

export const VOORVOEGSEL = 'Ongeldige invoer: ';

/**
 * Wat de API zegt bij een 400 (`werkvoorraad.controller.ts`): `leesMeldingId` over het team-ID in het pad, `leesBody`
 * over het lichaam. `overdrachtfouten.test.ts` legt ze naast de code van de API.
 */
export const VORMFOUT = { team: 'Ongeldig melding-ID', invoer: 'Ongeldig verzoek' } as const;

const ONZEKER = [502, 504];

/** Alleen wat is ingevuld; een leeg veld laat de API zeggen wat er ontbreekt (beslispunt D). */
function lichaam({ van, naar, reden, toelichting }: Overdrachtinvoer): Record<string, string> {
  return {
    ...(van === '' ? {} : { van }),
    ...(naar === '' ? {} : { naar }),
    ...(reden === '' ? {} : { reden }),
    ...(toelichting.trim() === '' ? {} : { toelichting }),
  };
}

/** Draagt het werk over binnen dit team. Een weigering die het scherm niet apart noemt, gooit `BffFout`. */
export async function draagOver(team: string, invoer: Overdrachtinvoer): Promise<Overdracht> {
  let antwoord: Response;
  try {
    antwoord = await fetch(`/api/teams/${encodeURIComponent(team)}/overdragen`, {
      method: 'POST',
      headers: { ...CSRF, 'content-type': 'application/json' },
      body: JSON.stringify(lichaam(invoer)),
    });
  } catch {
    return { soort: 'onzeker' };
  }
  if (ONZEKER.includes(antwoord.status)) return { soort: 'onzeker' };
  if (antwoord.status === 401) return { soort: 'sessie verlopen' };
  if (antwoord.status === 403) return { soort: 'geen teamleider' };
  if (antwoord.status === 404) return { soort: 'niet gevonden' };
  if (antwoord.status === 400) {
    const weigering = weigeringSchema.safeParse(await antwoord.json().catch(() => null));
    const message = weigering.success ? weigering.data.message : '';
    const oorzaak = message === VORMFOUT.team ? 'team' : message === VORMFOUT.invoer ? 'invoer' : 'onbekend';
    return { soort: 'vormfout', oorzaak };
  }
  if (antwoord.status === 503) return { soort: 'bezet', opnieuwNa: opnieuwNa(antwoord) };
  if (antwoord.status === 422) {
    const weigering = weigeringSchema.safeParse(await antwoord.json().catch(() => null));
    const message = weigering.success ? weigering.data.message : '';
    return { soort: 'ongeldig', fout: message.startsWith(VOORVOEGSEL) ? message.slice(VOORVOEGSEL.length) : message };
  }
  if (!antwoord.ok) throw new BffFout(antwoord.status);
  const overgedragen = overgedragenSchema.safeParse(await antwoord.json().catch(() => null));
  // Geslaagd, maar niet te lezen: de API deed het wel; het scherm zegt dat het niet zeker is.
  return overgedragen.success ? { soort: 'overgedragen', overgedragen: overgedragen.data } : { soort: 'onzeker' };
}
