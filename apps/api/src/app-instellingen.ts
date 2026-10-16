import type { INestApplication } from '@nestjs/common';

/** Instellingen die voor elke API-instantie gelden, ook in tests. */
export function pasInstellingenToe(app: INestApplication): void {
  // Geen X-Powered-By: verraadt het framework zonder dat iemand het nodig heeft.
  const express = app.getHttpAdapter().getInstance() as { disable(instelling: string): void };
  express.disable('x-powered-by');
}
