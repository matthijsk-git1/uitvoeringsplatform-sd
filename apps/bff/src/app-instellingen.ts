import type { INestApplication } from '@nestjs/common';
import { CsrfGuard } from './auth/csrf.guard.js';
import type { Configuratie } from './configuratie.js';
import { groteJsonOp } from './grote-json.js';

/** Instellingen die voor elke BFF-instantie gelden, ook in tests. */
export function pasInstellingenToe(
  app: INestApplication,
  { vertrouwdeProxyHops }: Pick<Configuratie, 'vertrouwdeProxyHops'> = { vertrouwdeProxyHops: 0 },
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
  // Alleen een document toevoegen (werkplek) en een persoonlijk plan indienen (portaal) mogen een grote body
  // hebben (ADR-0030, R-020); elders blijft 100 kB. Welke route bij welke app hoort, bewaakt de proxy.
  app.use(groteJsonOp(/^\/api\/(meldingen\/[^/]+\/documenten|portaal\/meldingen\/[^/]+\/persoonlijk-plan)\/?$/));
  // Op elke route, ook toekomstige: een wijzigend verzoek zonder de eigen header is geweigerd.
  app.useGlobalGuards(new CsrfGuard());
}
