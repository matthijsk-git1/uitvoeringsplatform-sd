import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { Publiek } from '../authenticatie/decorators.js';
import { Beschikbaarheid } from '../gemeente/beschikbaarheid.js';
import { GEEN_GEMEENTE, log } from '../log/log.js';

/**
 * Readiness-check (ADR-0014, aanvullingen 2026-12-05 en 2026-12-23). Bewust publiek: geen token en geen gemeente, en het antwoord
 * zegt alleen gereed of niet. Gereed zolang minstens één gemeente te bedienen is: elke pod deelt dezelfde databases, dus een pod
 * uit dienst nemen helpt de gemeente met de storing niet en sluit alle andere af (AUD-007). Ook een gedeeltelijke storing staat
 * daarom niet in het antwoord, alleen in de log (`Beschikbaarheid`). `GET /health` blijft de liveness-check zonder databasecontact.
 */
@Controller('gereed')
export class GereedheidController {
  #centraal = false;

  constructor(@Inject(Beschikbaarheid) private readonly beschikbaarheid: Beschikbaarheid) {}

  @Get()
  @Publiek()
  async gereed(): Promise<{ status: 'gereed' }> {
    const standen = [...(await this.beschikbaarheid.standen()).values()];
    const centraal = !standen.includes('beschikbaar');
    if (centraal && !this.#centraal) log.fout(GEEN_GEMEENTE, 'gereedheid: geen enkele gemeente is te bedienen');
    if (!centraal && this.#centraal) log.info(GEEN_GEMEENTE, 'gereedheid: er is weer een gemeente te bedienen');
    this.#centraal = centraal;
    if (centraal) throw new ServiceUnavailableException({ status: 'niet gereed' });
    return { status: 'gereed' };
  }
}
