import { Controller, Get } from '@nestjs/common';
import { Publiek } from '../authenticatie/decorators.js';

/**
 * Liveness-check. Bewust publiek: geen token, geen gemeente, geen persoonsgegevens en geen
 * databasecontact (ADR-0010, ADR-0014).
 */
@Controller('health')
export class GezondheidController {
  @Get()
  @Publiek()
  status(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
