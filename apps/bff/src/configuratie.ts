import { z } from 'zod';

/** Configuratie van de BFF (ADR-0018). Geheimen alleen uit de omgeving, nooit in een melding. */
export interface Configuratie {
  /** Client-ID van de werkplek in elke realm. */
  readonly clientId: string;
  readonly gemeenten: readonly GemeenteRealm[];
  readonly apiUrl: string;
  /** Origin van de werkplek; daar liggen ook /auth en /api (één origin, ADR-0018). */
  readonly werkplekUrl: string;
  readonly redirectUri: string;
  /**
   * Hoeveel proxy's vóór de BFF hun afzender achteraan in X-Forwarded-For zetten (dreigingsmodel
   * D1). 0: de header telt niet. In het cluster 1: nginx in de pod van de werkplek. Een hop te veel
   * laat de afzender zijn eigen adres kiezen.
   */
  readonly vertrouwdeProxyHops: number;
}

export interface GemeenteRealm {
  readonly gemeente: string;
  readonly issuer: string;
  readonly clientSecret: string;
}

/** Injectietoken voor de configuratie. */
export const CONFIGURATIE = Symbol('Configuratie');

type Omgeving = Readonly<Record<string, string | undefined>>;

// Dezelfde regel als in de API (apps/api/src/gemeente/configuratie.ts): de naam komt in URL's.
const gemeentenaam = /^[a-z][a-z0-9_]*$/;

const httpUrl = z.url({ protocol: /^https?$/ });

const schema = z.object({
  GEMEENTEN: z
    .string()
    .transform((waarde) =>
      waarde
        .split(',')
        .map((naam) => naam.trim())
        .filter((naam) => naam.length > 0),
    )
    .pipe(
      z
        .array(z.string().regex(gemeentenaam))
        .min(1)
        .refine((namen) => new Set(namen).size === namen.length, 'dubbele gemeente'),
    ),
  KEYCLOAK_URL: httpUrl,
  API_URL: httpUrl,
  // Alleen een origin: de redirect-URI en de cookies horen bij de hele origin.
  WERKPLEK_URL: httpUrl.refine((url) => new URL(url).origin === url.replace(/\/$/, ''), 'alleen een origin'),
  VERTROUWDE_PROXY_HOPS: z
    .string()
    .regex(/^[0-9]$/)
    .transform(Number)
    .default(0),
});

const zonderSlash = (url: string): string => url.replace(/\/+$/, '');

export const secretVariabele = (gemeente: string): string => `WERKPLEK_CLIENT_SECRET_${gemeente.toUpperCase()}`;

export function leesConfiguratie(omgeving: Omgeving): Configuratie {
  const uitkomst = schema.safeParse(omgeving);
  if (!uitkomst.success) {
    // Alleen de namen van variabelen in de melding, nooit de waarden.
    const variabelen = [...new Set(uitkomst.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Ongeldige of ontbrekende configuratie: ${variabelen.join(', ')}`);
  }
  const { GEMEENTEN, KEYCLOAK_URL, API_URL, WERKPLEK_URL, VERTROUWDE_PROXY_HOPS } = uitkomst.data;

  const ontbrekend = GEMEENTEN.map(secretVariabele).filter((variabele) => !omgeving[variabele]);
  if (ontbrekend.length > 0) throw new Error(`Ongeldige of ontbrekende configuratie: ${ontbrekend.join(', ')}`);

  const werkplekUrl = zonderSlash(WERKPLEK_URL);
  return {
    clientId: 'werkplek',
    gemeenten: GEMEENTEN.map((gemeente) => ({
      gemeente,
      issuer: `${zonderSlash(KEYCLOAK_URL)}/realms/${gemeente}`,
      clientSecret: omgeving[secretVariabele(gemeente)] as string,
    })),
    apiUrl: zonderSlash(API_URL),
    werkplekUrl,
    redirectUri: `${werkplekUrl}/auth/terug`,
    vertrouwdeProxyHops: VERTROUWDE_PROXY_HOPS,
  };
}
