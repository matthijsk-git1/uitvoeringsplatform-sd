import { z } from 'zod';

// Instellingen van het betaalproces (ADR-0049), naast de databaseverbindingen met de eigen rol (leesBetalerConfiguratie). Het start alleen als iemand
// uitdrukkelijk zegt dat het financiële systeem is nagebootst: een koppeling met een echt systeem is er niet.

const schema = z.object({
  FINANCIEEL_SYSTEEM: z.enum(['nagebootst']),
  FINANCIEEL_SYSTEEM_URL: z.url({ protocol: /^https?$/ }),
  BETALER_INTERVAL_SECONDEN: z.coerce.number().int().min(1).max(3600).default(60),
  /** [A] Hoe vaak het proces navraagt hoe het met een aangeboden opdracht staat. */
  BETALER_NAVRAAG_NA_SECONDEN: z.coerce.number().int().min(1).max(86_400).default(3600),
  BETALER_HARTSLAG: z.string().trim().min(1).optional(),
});

export interface BetalerInstellingen {
  readonly url: string;
  readonly intervalSeconden: number;
  readonly navraagNaSeconden: number;
  /** Zonder pad geen hartslag: lokaal is er geen probe. */
  readonly hartslag: string | undefined;
}

export function leesBetalerInstellingen(omgeving: Readonly<Record<string, string | undefined>>): BetalerInstellingen {
  const uitkomst = schema.safeParse(omgeving);
  if (!uitkomst.success) {
    // Alleen de namen van variabelen, nooit de waarden.
    const variabelen = [...new Set(uitkomst.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Ongeldige of ontbrekende configuratie: ${variabelen.join(', ')}`);
  }
  const w = uitkomst.data;
  return {
    url: w.FINANCIEEL_SYSTEEM_URL.replace(/\/+$/, ''),
    intervalSeconden: w.BETALER_INTERVAL_SECONDEN,
    navraagNaSeconden: w.BETALER_NAVRAAG_NA_SECONDEN,
    hartslag: w.BETALER_HARTSLAG,
  };
}
