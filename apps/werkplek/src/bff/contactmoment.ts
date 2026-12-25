import { z } from 'zod';
import { CSRF } from './basis';
import { haal } from '../sessie';

// Het contactmoment (W8; R-019, R-VB2, ADR-0032): vastleggen (`POST /api/contactmomenten`) en registreren als
// melding (`POST /api/contactmomenten/:id/melding`). De schema's volgen precies wat de API geeft
// (`Vastgelegd` en `Geregistreerd` in apps/api/src/wmo-melding/application/contactmoment.ts). Er is geen route die
// een contactmoment teruggeeft of opsomt (CM2): het ID leeft alleen in het scherm.
//
// Het BSN (dreigingsmodel contactmoment, CM5 en CM10): alleen in de body van het verzoek, nooit in het adres, in de
// opslag van de browser of in een fout. De werkplek toetst alleen de vorm; de API beslist of de gemeente de
// persoon kent. Een fout hier noemt alleen de status, nooit de invoer.

/** De kanalen en het ene onderwerp (R-019; R-VB2), in de volgorde van de API (`domain/contactmoment.ts`). */
export const KANALEN = ['telefoon', 'balie', 'e-mail'] as const;
export const ONDERWERPEN = ['algemene voorziening'] as const;

export type Kanaal = (typeof KANALEN)[number];
export type Onderwerp = (typeof ONDERWERPEN)[number];

/**
 * Alleen de vorm: negen cijfers. De API toetst ook de elfproef (400) en beslist of het BSN bij een persoon hoort die
 * de gemeente kent (422).
 */
export const BSN_VORM = /^\d{9}$/;

export const vastgelegdSchema = z.object({
  soort: z.literal('contactmoment'),
  id: z.string(),
  kanaal: z.enum(KANALEN),
  onderwerp: z.enum(ONDERWERPEN),
  /** ISO met tijdzone. */
  tijdstip: z.string(),
  /** Hangt het aan een persoon? Welke, staat niet in het antwoord (CM1, CM5). */
  aanPersoon: z.boolean(),
});

export const geregistreerdSchema = z.object({
  contactmoment: z.string(),
  melding: z.string(),
  zaaknummer: z.string(),
  /** De dag van het contactmoment (besluit B4). */
  meldingsdatum: z.string(),
  /**
   * De ontvangstbevestiging (R-008). Het scherm toont haar niet en toetst haar dus ook niet: verandert R-008, dan
   * blijft een geslaagde registratie een geslaagde registratie (review #243, K2).
   */
  bevestiging: z.unknown(),
});

export type Vastgelegd = z.infer<typeof vastgelegdSchema>;
export type Geregistreerd = z.infer<typeof geregistreerdSchema>;

/** Een antwoord dat geen 201 is: de status, en bij 503 na hoeveel seconden het opnieuw kan. Nooit de invoer. */
export interface Geweigerd {
  status: number;
  opnieuwNaSeconden?: number;
}

/**
 * De uitkomst van een verzoek:
 * - `gelukt`: 201 met een antwoord dat past;
 * - `geweigerd`: de API (of de BFF) zei nee, met de status;
 * - `onzeker`: geen antwoord van de API (geen verbinding, 502 of 504 van de BFF): het kan wel gelukt zijn;
 * - `onleesbaar`: 201, dus gelukt, maar het antwoord past niet bij het schema.
 */
export type Uitkomst<T> = { gelukt: T } | { geweigerd: Geweigerd } | { onzeker: true } | { onleesbaar: true };

/** De BFF kreeg geen antwoord van de API: 502 (geen verbinding) of 504 (na 10 seconden, api-proxy.controller.ts). */
const GEEN_ANTWOORD = [502, 504];

async function verstuur<T>(pad: string, body: unknown, schema: z.ZodType<T>): Promise<Uitkomst<T>> {
  let antwoord: Response;
  try {
    antwoord = await haal(pad, {
      method: 'POST',
      ...(body === undefined
        ? { headers: CSRF }
        : { headers: { ...CSRF, 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    // Geen antwoord: het verzoek kan de API wel bereikt hebben.
    return { onzeker: true };
  }
  if (GEEN_ANTWOORD.includes(antwoord.status)) return { onzeker: true };
  if (antwoord.status !== 201) {
    const seconden = Number.parseInt(antwoord.headers.get('retry-after') ?? '', 10);
    return {
      geweigerd: {
        status: antwoord.status,
        ...(antwoord.status === 503 && seconden > 0 ? { opnieuwNaSeconden: seconden } : {}),
      },
    };
  }
  const gelezen = schema.safeParse(await antwoord.json().catch(() => undefined));
  return gelezen.success ? { gelukt: gelezen.data } : { onleesbaar: true };
}

/** Legt een contactmoment vast; anoniem zonder BSN. Het BSN gaat alleen in de body. */
export function legContactmomentVast(invoer: {
  kanaal: Kanaal;
  onderwerp: Onderwerp;
  bsn?: string;
}): Promise<Uitkomst<Vastgelegd>> {
  return verstuur('/api/contactmomenten', invoer, vastgelegdSchema);
}

/** Registreert het contactmoment als melding (GC-034); zonder body. */
export function registreerAlsMelding(contactmoment: string): Promise<Uitkomst<Geregistreerd>> {
  return verstuur(`/api/contactmomenten/${encodeURIComponent(contactmoment)}/melding`, undefined, geregistreerdSchema);
}
