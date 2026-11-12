import type { INestApplication } from '@nestjs/common';
import type { App } from './app-soort.js';
import { CsrfGuard } from './auth/csrf.guard.js';
import type { Configuratie } from './configuratie.js';
import { groteJsonOp } from './grote-json.js';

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
  // Alleen de grote route van deze app mag een grote body hebben; elders blijft 100 kB. nginx laat op beide
  // paden 7 MB toe; de grens per app bewaakt de BFF.
  app.use(groteJsonOp(GROTE_ROUTE[soort]));
  // Op elke route, ook toekomstige: een wijzigend verzoek zonder de eigen header is geweigerd.
  app.useGlobalGuards(new CsrfGuard());
}
