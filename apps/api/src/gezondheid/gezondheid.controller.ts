import { Controller, Get } from '@nestjs/common';

/**
 * Liveness-check. Bewust publiek: geen token, geen gemeente, geen persoonsgegevens en geen
 * databasecontact (ADR-0010).
 */
@Controller('health')
export class GezondheidController {
  @Get()
  status(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
