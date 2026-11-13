import type { INestApplication } from '@nestjs/common';
import { groteJsonOp } from './grote-json.js';

interface Antwoord {
  setHeader(naam: string, waarde: string): unknown;
}

/** Instellingen die voor elke API-instantie gelden, ook in tests. */
export function pasInstellingenToe(app: INestApplication): void {
  // Geen X-Powered-By: verraadt het framework zonder dat iemand het nodig heeft.
  const express = app.getHttpAdapter().getInstance() as { disable(instelling: string): void };
  express.disable('x-powered-by');
  // Geen antwoord in een cache: de browser of een proxy bewaart anders het verslag of de hulpvraag, ook op een
  // gedeelde computer (dreigingsmodel verslag I5, VS1). Als eerste, dus ook op elke fout (400, 401, 403, 404,
  // 413, 422, 500). Een route mag het zelf overschrijven; een document zet ook no-store (ADR-0030).
  app.use((_verzoek: unknown, antwoord: Antwoord, verder: () => void) => {
    antwoord.setHeader('Cache-Control', 'no-store');
    verder();
  });
  // Alleen een document toevoegen en een persoonlijk plan indienen mogen een grote body hebben (ADR-0030,
  // R-020); elders blijft 100 kB. Vóór de parser van NestJS, die bij app.listen wordt geregistreerd.
  app.use(groteJsonOp(/^\/(meldingen\/[^/]+\/documenten|portaal\/meldingen\/[^/]+\/persoonlijk-plan)\/?$/));
}
