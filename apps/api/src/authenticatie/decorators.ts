import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Gebruiker } from './token-controle.js';

export const PUBLIEK = 'uitvoeringsplatform:publiek';
export const ROLLEN = 'uitvoeringsplatform:rollen';
export const TOEGANG_IN_USE_CASE = 'uitvoeringsplatform:toegang-in-use-case';

/** De request waar de authenticatieguard de gebruiker aan hangt. */
export interface VerzoekMetGebruiker {
  headers: Record<string, string | string[] | undefined>;
  gebruiker?: Gebruiker;
}

/** Route zonder token. Alleen voor routes zonder gegevens, zoals /health (ADR-0010). */
export const Publiek = () => SetMetadata(PUBLIEK, true);

/** Welke rollen de route mogen gebruiken. Een route zonder @Rollen en zonder @Publiek weigert iedereen. */
export const Rollen = (...rollen: string[]) => SetMetadata(ROLLEN, rollen);

/**
 * Elke geauthenticeerde gebruiker van de gemeente komt door de rollenguard; de use case beslist
 * over rol en relatie, zodat elke weigering 404 met een auditregel kan zijn (ADR-0020). Alleen
 * voor routes op één melding.
 */
export const ToegangInUseCase = () => SetMetadata(TOEGANG_IN_USE_CASE, true);

/** De gebruiker uit het token, gezet door de authenticatieguard. */
export const HuidigeGebruiker = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Gebruiker | undefined => {
    return context.switchToHttp().getRequest<VerzoekMetGebruiker>().gebruiker;
  },
);
