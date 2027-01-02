import type { INestApplication } from '@nestjs/common';
import { groteJsonOp, VERSLAG_JSON_LIMIET } from './grote-json.js';
import { metVerzoeknummer, VERZOEKKOP, verzoeknummerUit } from './log/verzoeknummer.js';

interface Antwoord {
  setHeader(naam: string, waarde: string): unknown;
}

/** Instellingen die voor elke API-instantie gelden, ook in tests. */
export function pasInstellingenToe(app: INestApplication): void {
  // Geen X-Powered-By: verraadt het framework zonder dat iemand het nodig heeft.
  const express = app.getHttpAdapter().getInstance() as { disable(instelling: string): void };
  express.disable('x-powered-by');
  // Als eerste, zodat elke logregel bij dit verzoek het nummer van de BFF draagt (AUD-009; ADR-0003, aanvulling 2026-12-25).
  app.use(({ headers }: { headers: Record<string, unknown> }, _antwoord: unknown, verder: () => void) => {
    metVerzoeknummer(verzoeknummerUit(headers[VERZOEKKOP]), verder);
  });
  // Geen antwoord in een cache: de browser of een proxy bewaart anders het verslag of de hulpvraag, ook op een
  // gedeelde computer (dreigingsmodel verslag I5, VS1). Vóór alles wat kan weigeren, dus ook op elke fout (400, 401, 403, 404,
  // 413, 422, 500). Een route mag het zelf overschrijven; een document zet ook no-store (ADR-0030).
  app.use((_verzoek: unknown, antwoord: Antwoord, verder: () => void) => {
    antwoord.setHeader('Cache-Control', 'no-store');
    verder();
  });
  // Alleen een document toevoegen (bij een melding, een aanvraag jeugdhulp of een aanvraag bijstand), een persoonlijk plan indienen en een aanvraag op papier
  // aannemen mogen een grote body hebben (ADR-0030, R-020; R-097 van inkomen); het verslag tot 1 MB (hieronder); elders blijft 100 kB. Vóór de parser van NestJS, die bij app.listen wordt geregistreerd.
  app.use(
    groteJsonOp(
      /^\/((meldingen|jeugd\/aanvragen|(portaal\/)?inkomen\/aanvragen)\/[^/]+\/documenten|portaal\/meldingen\/[^/]+\/persoonlijk-plan|inkomen\/papieren-aanvragen)\/?$/,
    ),
  );
  // Een vol concept van het verslag past niet altijd in 100 kB: zeven onderwerpen in tekens van meer bytes
  // (dreigingsmodel verslag D2, VS4). Het concept bijwerken en een correctie verwerken mogen tot 1 MB.
  app.use(groteJsonOp(/^\/meldingen\/[^/]+\/verslag\/?$/, VERSLAG_JSON_LIMIET, 'PUT'));
  app.use(groteJsonOp(/^\/meldingen\/[^/]+\/verslag\/correcties\/[^/]+\/verwerken\/?$/, VERSLAG_JSON_LIMIET));
}
