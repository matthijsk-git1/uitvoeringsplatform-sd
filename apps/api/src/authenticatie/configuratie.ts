import { z } from 'zod';
import type { GemeenteId } from '../gemeente/gemeente.js';

/** Welke issuers de API accepteert, en voor welke gemeente (ADR-0014). */
export interface AuthenticatieConfiguratie {
  readonly audience: string;
  /** Issuer -> gemeente. Keycloak-specifiek: een realm per gemeente op {KEYCLOAK_URL}/realms/<gemeente>. */
  readonly issuers: ReadonlyMap<string, GemeenteId>;
}

type Omgeving = Readonly<Record<string, string | undefined>>;

const schema = z.object({
  KEYCLOAK_URL: z.url(),
  API_AUDIENCE: z.string().trim().min(1),
});

export function leesAuthenticatieConfiguratie(
  omgeving: Omgeving,
  gemeenten: readonly GemeenteId[],
): AuthenticatieConfiguratie {
  const uitkomst = schema.safeParse(omgeving);
  if (!uitkomst.success) {
    // Alleen de namen van variabelen, nooit de waarden.
    const variabelen = [...new Set(uitkomst.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Ongeldige of ontbrekende configuratie: ${variabelen.join(', ')}`);
  }
  const basis = uitkomst.data.KEYCLOAK_URL.replace(/\/+$/, '');
  return {
    audience: uitkomst.data.API_AUDIENCE,
    issuers: new Map(gemeenten.map((gemeente) => [`${basis}/realms/${gemeente}`, gemeente])),
  };
}
