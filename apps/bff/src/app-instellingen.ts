import { ForbiddenException, type INestApplication } from '@nestjs/common';
import type { App } from './app-soort.js';
import { CsrfGuard, csrfInOrde } from './auth/csrf.guard.js';
import { SESSIES } from './auth/poorten.js';
import type { Configuratie } from './configuratie.js';
import { groteJsonOp } from './grote-json.js';
import type { SessieService } from './sessie/sessie.service.js';

/**
 * De ene route met een grote body per app (ADR-0030, DOC4): een document toevoegen in de werkplek, een
 * persoonlijk plan indienen in het portaal (R-020). Elders, ook op de route van de andere app, 100 kB.
 */
const GROTE_ROUTE: Readonly<Record<App, RegExp>> = {
  werkplek: /^\/api\/meldingen\/[^/]+\/documenten\/?$/,
  portaal: /^\/api\/portaal\/meldingen\/[^/]+\/persoonlijk-plan\/?$/,
};

/** Instellingen die voor elke BFF-instantie gelden, ook in tests. */
export function pasInstellingenToe(
  app: INestApplication,
  { app: soort, vertrouwdeProxyHops }: Pick<Configuratie, 'app' | 'vertrouwdeProxyHops'>,
): void {
  const express = app.getHttpAdapter().getInstance() as {
    disable(instelling: string): void;
    set(instelling: string, waarde: unknown): void;
  };
  // Geen X-Powered-By: verraadt het framework zonder dat iemand het nodig heeft.
  express.disable('x-powered-by');
  // Het adres van de afzender (de inloglimiet, D1): achter n vertrouwde proxy's het n-de adres van
  // achteren in X-Forwarded-For. Wat de afzender er zelf vóór zet, telt zo niet mee.
  if (vertrouwdeProxyHops > 0) express.set('trust proxy', vertrouwdeProxyHops);
  // Geen antwoord in een cache (dreigingsmodel verslag I5, VS1): niet wie je bent (/auth/ik), niet een redirect
  // met een cookie, en niet /api/*. Als eerste, dus ook op elke weigering van de BFF zelf (401, 403, 404, 413,
  // 502, 504). Op /api/* geeft de proxy daarna de Cache-Control van de API door, als die er een zet.
  app.use((_verzoek: unknown, antwoord: { setHeader(naam: string, waarde: string): unknown }, verder: () => void) => {
    antwoord.setHeader('Cache-Control', 'no-store');
    verder();
  });
  // Alleen de grote route van deze app mag een grote body hebben; elders blijft 100 kB. nginx laat op beide
  // paden 7 MB toe; de grens per app bewaakt de BFF. Vóór het lezen dezelfde controles als daarna de guard
  // (403) en de proxy (401), in die volgorde: wie niet mag, laat de BFF geen 7 MB lezen (DOC4).
  app.use(
    groteJsonOp(GROTE_ROUTE[soort], async (verzoek) => {
      if (!csrfInOrde(verzoek)) throw new ForbiddenException();
      await app.get<SessieService>(SESSIES).geldigeSessie(verzoek);
    }),
  );
  // Op elke route, ook toekomstige: een wijzigend verzoek zonder de eigen header is geweigerd.
  app.useGlobalGuards(new CsrfGuard());
}
