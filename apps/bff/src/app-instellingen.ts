import type { INestApplication } from '@nestjs/common';
import { CsrfGuard } from './auth/csrf.guard.js';

/** Instellingen die voor elke BFF-instantie gelden, ook in tests. */
export function pasInstellingenToe(app: INestApplication): void {
  // Geen X-Powered-By: verraadt het framework zonder dat iemand het nodig heeft.
  const express = app.getHttpAdapter().getInstance() as { disable(instelling: string): void };
  express.disable('x-powered-by');
  // Op elke route, ook toekomstige: een wijzigend verzoek zonder de eigen header is geweigerd.
  app.useGlobalGuards(new CsrfGuard());
}
