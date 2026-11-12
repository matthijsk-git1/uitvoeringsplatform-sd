import { type CanActivate, type ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

export const CSRF_HEADER = 'x-werkplek';

const VEILIG = new Set(['GET', 'HEAD', 'OPTIONS']);

interface Verzoek {
  readonly method: string;
  readonly headers: Readonly<Record<string, unknown>>;
}

/** Wijzigt het verzoek niets, of draagt het de eigen header? Ook vóór de grote body (DOC4). */
export function csrfInOrde(verzoek: Verzoek): boolean {
  return VEILIG.has(verzoek.method) || verzoek.headers[CSRF_HEADER] === '1';
}

/**
 * Naast SameSite=Strict: elk verzoek dat iets wijzigt, moet een eigen header meesturen. Een
 * formulier of link van een andere site kan dat niet (ADR-0018).
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (csrfInOrde(context.switchToHttp().getRequest<Verzoek>())) return true;
    throw new ForbiddenException();
  }
}
