import type { Route } from './routes.testhulp.js';

// De controle op de tests van de API (security.md; #624): elke route heeft een test over HTTP die de use case bereikt, ook door iemand die er
// niet bij mag en vanuit een andere gemeente. Ontbreekt er een, dan faalt `pnpm --filter @uitvoeringsplatform/api test`, met de naam van de
// route. Gemeten aan de verzoeken die de unittests echt doen (verzoeken-vastleggen.testhulp.ts), niet aan de tekst van een testbestand. Of een
// test ook het goede controleert, ziet deze controle niet. Zonder token en met een verkeerde rol: authenticatie/toegang-per-route.test.ts.

/** Een verzoek met deze kop is geen test van een route: het gaat naar elke route die er is, ook naar een zonder eigen test. */
export const TELT_NIET = 'x-telt-niet-als-test';

/** Eén verzoek aan een server in een test, met de gemeente uit het token. Nooit de inhoud. */
export interface Verzoek {
  readonly methode: string;
  readonly pad: string;
  readonly status: number;
  /** De realm uit het token; null zonder leesbaar token. */
  readonly realm: string | null;
}

/** Langs de guards en langs de controle op de vorm. Een 5xx zegt niets over de use case. */
const bereikteDeUseCase = ({ realm, status }: Verzoek): boolean =>
  realm !== null && ![400, 401, 403, 413].includes(status) && status < 500;

/** De route van een verzoek. Een vast deel van een pad gaat voor een parameter: `/lijst/uitgezonderd` is niet `/lijst/:id`. */
function routeVan(routes: readonly Route[], { methode, pad }: Verzoek): Route | undefined {
  const parameters = (route: Route) => route.pad.split(':').length;
  return routes
    .filter((r) => r.methode === methode && new RegExp(`^${r.pad.replace(/:[^/]+/g, '[^/]+')}/?$`).test(pad))
    .sort((a, b) => parameters(a) - parameters(b))[0];
}

/**
 * Wat er ontbreekt, in zinnen die zeggen om welke route het gaat. Leeg als alles klopt.
 * `integratietest` noemt per route het bestand waarin hij alleen tegen de echte database over HTTP is getest.
 */
export function ontbrekendeTests(
  routes: readonly Route[],
  verzoeken: readonly Verzoek[],
  integratietest: Readonly<Record<string, string>>,
  bestaat: (bestand: string) => boolean,
): string[] {
  const perRoute = new Map<Route | undefined, Verzoek[]>();
  for (const verzoek of verzoeken.filter(bereikteDeUseCase)) {
    const route = routeVan(routes, verzoek);
    perRoute.set(route, [...(perRoute.get(route) ?? []), verzoek]);
  }
  const beschermd = routes.filter((r) => !r.publiek);
  const fouten = beschermd.flatMap((r) => {
    const eigen = perRoute.get(r) ?? [];
    const bestand = integratietest[r.route];
    if (bestand !== undefined) return bestaat(bestand) ? [] : [`${r.route}: de integratietest ${bestand} bestaat niet`];
    if (eigen.length === 0) return [`${r.route}: geen test over HTTP die de use case bereikt`];
    return [
      ...(r.toegangInUseCase && !eigen.some((v) => v.status === 404)
        ? [`${r.route}: geen test met iemand die er niet bij mag (404)`]
        : []),
      ...(new Set(eigen.map((v) => v.realm)).size < 2 ? [`${r.route}: geen test vanuit een andere gemeente`] : []),
    ];
  });
  const bekend = new Set(beschermd.map((r) => r.route));
  const verdwenen = Object.keys(integratietest).filter((route) => !bekend.has(route));
  return [...fouten, ...verdwenen.map((route) => `${route}: staat bij de integratietests, maar bestaat niet`)];
}
