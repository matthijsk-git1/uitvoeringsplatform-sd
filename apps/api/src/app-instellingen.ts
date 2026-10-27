import type { INestApplication } from '@nestjs/common';
import { groteJsonOp } from './grote-json.js';

/** Instellingen die voor elke API-instantie gelden, ook in tests. */
export function pasInstellingenToe(app: INestApplication): void {
  // Geen X-Powered-By: verraadt het framework zonder dat iemand het nodig heeft.
  const express = app.getHttpAdapter().getInstance() as { disable(instelling: string): void };
  express.disable('x-powered-by');
  // Alleen een document toevoegen en een persoonlijk plan indienen mogen een grote body hebben (ADR-0030,
  // R-020); elders blijft 100 kB. Vóór de parser van NestJS, die bij app.listen wordt geregistreerd.
  app.use(groteJsonOp(/^\/(meldingen\/[^/]+\/documenten|portaal\/meldingen\/[^/]+\/persoonlijk-plan)\/?$/));
}
