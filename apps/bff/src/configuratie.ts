import { z } from 'zod';
import { type App, APPS } from './app-soort.js';

/** Configuratie van de BFF (ADR-0018, ADR-0026). Geheimen alleen uit de omgeving, nooit in een melding. */
export interface Configuratie {
  /** De app die dit proces bedient; ook het client-ID in elke realm. */
  readonly app: App;
  readonly clientId: App;
  readonly gemeenten: readonly GemeenteRealm[];
  readonly apiUrl: string;
  /** Origin van de app; daar liggen ook /auth en /api (één origin, ADR-0018). */
  readonly appUrl: string;
  readonly redirectUri: string;
  /** Cookienamen per app: cookies gelden per host, niet per poort (RFC 6265, ADR-0026). */
  readonly cookies: { readonly sessie: string; readonly inlog: string };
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
// Alleen een origin: de redirect-URI en de cookies horen bij de hele origin.
const origin = httpUrl.refine((url) => new URL(url).origin === url.replace(/\/$/, ''), 'alleen een origin');

const appSchema = z.object({ BFF_APP: z.enum(APPS).default('werkplek') });

const basisSchema = z.object({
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
  VERTROUWDE_PROXY_HOPS: z
    .string()
    .regex(/^[0-9]$/)
    .transform(Number)
    .default(0),
});

const zonderSlash = (url: string): string => url.replace(/\/+$/, '');

/** `WERKPLEK_URL` of `PORTAAL_URL`. */
export const urlVariabele = (app: App): string => `${app.toUpperCase()}_URL`;

/** `WERKPLEK_CLIENT_SECRET_<GEMEENTE>` of `PORTAAL_CLIENT_SECRET_<GEMEENTE>`. */
export const secretVariabele = (app: App, gemeente: string): string =>
  `${app.toUpperCase()}_CLIENT_SECRET_${gemeente.toUpperCase()}`;

function fout(variabelen: readonly string[]): Error {
  // Alleen de namen van variabelen in de melding, nooit de waarden.
  return new Error(`Ongeldige of ontbrekende configuratie: ${[...new Set(variabelen)].join(', ')}`);
}

export function leesConfiguratie(omgeving: Omgeving): Configuratie {
  const appUitkomst = appSchema.safeParse(omgeving);
  if (!appUitkomst.success) throw fout(['BFF_APP']);
  const app = appUitkomst.data.BFF_APP;

  const uitkomst = basisSchema.safeParse(omgeving);
  const url = origin.safeParse(omgeving[urlVariabele(app)]);
  if (!uitkomst.success || !url.success) {
    throw fout([
      ...(uitkomst.success ? [] : uitkomst.error.issues.map((issue) => String(issue.path[0]))),
      ...(url.success ? [] : [urlVariabele(app)]),
    ]);
  }
  const { GEMEENTEN, KEYCLOAK_URL, API_URL, VERTROUWDE_PROXY_HOPS } = uitkomst.data;

  const ontbrekend = GEMEENTEN.map((g) => secretVariabele(app, g)).filter((variabele) => !omgeving[variabele]);
  if (ontbrekend.length > 0) throw fout(ontbrekend);

  const appUrl = zonderSlash(url.data);
  return {
    app,
    clientId: app,
    gemeenten: GEMEENTEN.map((gemeente) => ({
      gemeente,
      issuer: `${zonderSlash(KEYCLOAK_URL)}/realms/${gemeente}`,
      clientSecret: omgeving[secretVariabele(app, gemeente)] as string,
    })),
    apiUrl: zonderSlash(API_URL),
    appUrl,
    redirectUri: `${appUrl}/auth/terug`,
    cookies: { sessie: `${app}_sessie`, inlog: `${app}_inlog` },
    vertrouwdeProxyHops: VERTROUWDE_PROXY_HOPS,
  };
}
