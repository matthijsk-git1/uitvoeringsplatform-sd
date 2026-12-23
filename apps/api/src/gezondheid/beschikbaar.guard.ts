import { type CanActivate, type ExecutionContext, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PUBLIEK, type VerzoekMetGebruiker } from '../authenticatie/decorators.js';
import { Beschikbaarheid, SchemaLooptAchter } from '../gemeente/beschikbaarheid.js';

/**
 * Loopt het schema van een gemeente achter op de code, dan krijgt elk verzoek van die gemeente 503 (AUD-048; ADR-0014, aanvulling
 * 2026-12-23). Na de guards van de authenticatie: de gemeente komt uit het token. Geen autorisatie, die blijft waar ze was.
 */
@Injectable()
export class BeschikbaarGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(Beschikbaarheid) private readonly beschikbaarheid: Beschikbaarheid,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(PUBLIEK, [context.getHandler(), context.getClass()]) === true) {
      return true;
    }
    const gebruiker = context.switchToHttp().getRequest<VerzoekMetGebruiker>().gebruiker;
    // Draait deze guard ooit vóór de authenticatie, dan is de route dicht en niet ongemerkt zonder deze controle.
    if (!gebruiker) throw new UnauthorizedException();
    if (!(await this.beschikbaarheid.schemaPast(gebruiker.gemeente))) throw new SchemaLooptAchter();
    return true;
  }
}
