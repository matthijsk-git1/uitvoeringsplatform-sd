import { z } from 'zod';
import { BffFout, CSRF, opnieuwNa, redenVan422 } from './basis';
import { haal } from '../sessie';
import { zaakverwijzingSchema } from './zaakverwijzing';

// Werk overdragen door de teamleider (T3; R-010, R-022; ADR-0027; `POST /api/teams/:team/overdragen`), en bij Jeugd hetzelfde door de
// jeugdteamleider (R-041 van jeugd, AUD-069; `POST /api/jeugd/teams/:team/overdragen`). Eén aanroep
// met `van`, `naar`, `reden` en `toelichting`; alles van `van` in het team wat niet is afgerond, gaat over, alles of
// niets (C-R06). Het scherm toetst de invoer niet zelf (plan herverdelen en overdragen, beslispunt D): een leeg veld
// gaat niet mee, en de API zegt met 422 wat er ontbreekt, met een auditregel `overdragen geweigerd` op het team.

/**
 * Het antwoord: alleen de ID's van het team en de nieuwe consulent, en van elke overgedragen melding het ID en het zaaknummer
 * (`Overgedragen` in apps/api/src/wmo-melding/application/werk-overdragen.ts; dreigingsmodel `verdelen.md`, I1).
 * `strict`: een veld erbij is een antwoord dat het scherm niet kent.
 */
export const overgedragenSchema = z
  .object({ team: z.string(), consulent: z.string(), meldingen: z.array(zaakverwijzingSchema) })
  .strict();

export type Overgedragen = z.infer<typeof overgedragenSchema>;

/** Bij Jeugd hetzelfde, met aanvragen (`JeugdwerkOvergedragen` in apps/api/src/jeugd/application/jeugdwerk-verdelen.ts). */
export const jeugdwerkOvergedragenSchema = z
  .object({ team: z.string(), consulent: z.string(), aanvragen: z.array(zaakverwijzingSchema) })
  .strict();

export type JeugdwerkOvergedragen = z.infer<typeof jeugdwerkOvergedragenSchema>;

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
  /** `zaken`: de zaaknummers van de meldingen of aanvragen. */
  | { soort: 'overgedragen'; team: string; consulent: string; zaken: string[] }
  /** Zonder de rol teamleider (403, zonder auditregel). */
  | { soort: 'geen teamleider' }
  /** Geen teamleider van dit team, of de nieuwe consulent is geen consulent in het team (404, met een auditregel). */
  | { soort: 'niet gevonden' }
  /**
   * Een invoerfout (422); `reden` is de fout als vaste waarde, zoals `reden ontbreekt` (ADR-0028, aanvulling
   * 2026-12-04), of leeg.
   */
  | { soort: 'ongeldig'; reden: string }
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

/** Wat de API zegt bij een 400: een zin in `message`. */
const vormfoutSchema = z.object({ message: z.string() });

/**
 * Wat de API zegt bij een 400 (`werkvoorraad.controller.ts`): `leesMeldingId` over het team-ID in het pad, `leesBody`
 * over het lichaam. Een 400 heeft geen reden als veld; `overdrachtfouten.test.ts` legt deze zinnen naast de code van
 * de API.
 */
export const VORMFOUT = { team: 'Ongeldig melding-ID', invoer: 'Ongeldig verzoek' } as const;
/** Bij Jeugd (`werkplek-verzoek.ts`): een andere zin over het nummer in het pad. */
export const VORMFOUT_JEUGD = { ...VORMFOUT, team: 'Ongeldig nummer' } as const;

/** Wat per domein verschilt: waar het heen gaat, welke zin een onleesbaar team-ID geeft, en hoe de zaken heten. */
const ROUTES = {
  Wmo: {
    teams: '/api/teams',
    vormfout: VORMFOUT,
    schema: overgedragenSchema.transform(({ meldingen, ...rest }) => ({
      ...rest,
      zaken: meldingen.map((m) => m.zaaknummer),
    })),
  },
  Jeugd: {
    teams: '/api/jeugd/teams',
    vormfout: VORMFOUT_JEUGD,
    schema: jeugdwerkOvergedragenSchema.transform(({ aanvragen, ...rest }) => ({
      ...rest,
      zaken: aanvragen.map((a) => a.zaaknummer),
    })),
  },
};

export type Overdraagdomein = keyof typeof ROUTES;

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
export async function draagOver(domein: Overdraagdomein, team: string, invoer: Overdrachtinvoer): Promise<Overdracht> {
  const { teams, vormfout, schema } = ROUTES[domein];
  let antwoord: Response;
  try {
    antwoord = await haal(`${teams}/${encodeURIComponent(team)}/overdragen`, {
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
    const weigering = vormfoutSchema.safeParse(await antwoord.json().catch(() => null));
    const message = weigering.success ? weigering.data.message : '';
    const oorzaak = message === vormfout.team ? 'team' : message === vormfout.invoer ? 'invoer' : 'onbekend';
    return { soort: 'vormfout', oorzaak };
  }
  if (antwoord.status === 503) return { soort: 'bezet', opnieuwNa: opnieuwNa(antwoord) };
  if (antwoord.status === 422) return { soort: 'ongeldig', reden: await redenVan422(antwoord) };
  if (!antwoord.ok) throw new BffFout(antwoord.status);
  const overgedragen = schema.safeParse(await antwoord.json().catch(() => null));
  // Geslaagd, maar niet te lezen: de API deed het wel; het scherm zegt dat het niet zeker is.
  return overgedragen.success ? { soort: 'overgedragen', ...overgedragen.data } : { soort: 'onzeker' };
}
