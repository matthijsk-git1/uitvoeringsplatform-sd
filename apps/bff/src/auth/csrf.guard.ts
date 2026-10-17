import { type CanActivate, type ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

export const CSRF_HEADER = 'x-werkplek';

const VEILIG = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Naast SameSite=Strict: elk verzoek dat iets wijzigt, moet een eigen header meesturen. Een
 * formulier of link van een andere site kan dat niet (ADR-0018).
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const verzoek = context.switchToHttp().getRequest<{ method: string; headers: Record<string, unknown> }>();
    if (VEILIG.has(verzoek.method)) return true;
    if (verzoek.headers[CSRF_HEADER] === '1') return true;
    throw new ForbiddenException();
  }
}
