import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PUBLIEK, ROLLEN, TOEGANG_IN_USE_CASE, type VerzoekMetGebruiker } from './decorators.js';
import { NietGeauthenticeerd, TokenControle } from './token-controle.js';

function isPubliek(reflector: Reflector, context: ExecutionContext): boolean {
  return reflector.getAllAndOverride<boolean>(PUBLIEK, [context.getHandler(), context.getClass()]) === true;
}

/** Elke route vereist een geldig token, behalve @Publiek() (ADR-0014, security.md). */
@Injectable()
export class AuthenticatieGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(TokenControle) private readonly tokens: TokenControle,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (isPubliek(this.reflector, context)) return true;
    const verzoek = context.switchToHttp().getRequest<VerzoekMetGebruiker>();
    const header = verzoek.headers['authorization'];
    try {
      verzoek.gebruiker = await this.tokens.controleer(Array.isArray(header) ? undefined : header);
    } catch (fout) {
      // Geen details naar de client; de reden staat alleen in de fout.
      if (fout instanceof NietGeauthenticeerd) throw new UnauthorizedException();
      throw fout;
    }
    return true;
  }
}

/**
 * Rol vereist; zonder @Rollen is de route dicht (bij twijfel weigeren, security.md). Met
 * @ToegangInUseCase controleert de use case de rol (ADR-0020).
 */
@Injectable()
export class RollenGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (isPubliek(this.reflector, context)) return true;
    const vereist = this.reflector.getAllAndOverride<string[] | undefined>(ROLLEN, [
      context.getHandler(),
      context.getClass(),
    ]);
    const gebruiker = context.switchToHttp().getRequest<VerzoekMetGebruiker>().gebruiker;
    if (!gebruiker) throw new UnauthorizedException();
    const inUseCase = this.reflector.getAllAndOverride<boolean>(TOEGANG_IN_USE_CASE, [
      context.getHandler(),
      context.getClass(),
    ]);
    // Een inwoner hoort alleen op de routes van het portaal (ADR-0025): de use cases van de werkplek
    // schrijven een medewerker als actor.
    if (inUseCase === true && gebruiker.rollen.includes('inwoner')) throw new ForbiddenException();
    if (inUseCase === true) return true;
    if (!vereist || vereist.length === 0 || !vereist.some((rol) => gebruiker.rollen.includes(rol))) {
      throw new ForbiddenException();
    }
    return true;
  }
}
