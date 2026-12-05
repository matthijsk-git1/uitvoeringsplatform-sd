import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { Publiek } from '../authenticatie/decorators.js';
import type { GemeenteId } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { log } from '../log/log.js';

/**
 * Readiness-check (besluit 3 van plan-vervolg-in-sporen.md; ADR-0014, aanvulling 2026-12-05). Bewust publiek: geen
 * token en geen gemeente, en het antwoord zegt alleen gereed of niet. Welke gemeente niet antwoordt, staat alleen in
 * de log, en alleen als het verandert, zodat een probe elke paar seconden de log niet vult. `GET /health` blijft de
 * liveness-check zonder databasecontact.
 */
@Controller('gereed')
export class GereedheidController {
  #nietBereikbaar = new Set<GemeenteId>();

  constructor(@Inject(GemeenteDatabases) private readonly databases: GemeenteDatabases) {}

  @Get()
  @Publiek()
  async gereed(): Promise<{ status: 'gereed' }> {
    const nu = new Set(await this.databases.nietBereikbaar());
    for (const gemeente of nu) {
      if (!this.#nietBereikbaar.has(gemeente)) log.waarschuwing(gemeente, 'gereedheid: de database antwoordt niet');
    }
    for (const gemeente of this.#nietBereikbaar) {
      if (!nu.has(gemeente)) log.info(gemeente, 'gereedheid: de database antwoordt weer');
    }
    this.#nietBereikbaar = nu;
    if (nu.size > 0) throw new ServiceUnavailableException({ status: 'niet gereed' });
    return { status: 'gereed' };
  }
}
