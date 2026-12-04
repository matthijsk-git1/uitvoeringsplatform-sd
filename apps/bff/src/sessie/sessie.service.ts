import { UnauthorizedException } from '@nestjs/common';
import type { Identiteitsaanbieder } from '../auth/poorten.js';
import { leesCookies } from './cookies.js';
import type { Sessie, SessieOpslag } from './sessie-opslag.js';

/** Ververs het access-token als het binnen zoveel ms verloopt. */
const MARGE_MS = 30_000;

export interface Verzoek {
  readonly url: string;
  readonly headers: Record<string, string | string[] | undefined>;
}

export const cookieHeader = (verzoek: Verzoek): string | undefined => {
  const waarde = verzoek.headers['cookie'];
  return Array.isArray(waarde) ? waarde.join('; ') : waarde;
};

/** De sessie achter het cookie, voor auth en de proxy naar de API (ADR-0018). */
export class SessieService {
  constructor(
    private readonly aanbieder: Identiteitsaanbieder,
    private readonly opslag: SessieOpslag,
    private readonly nu: () => number,
    /** De naam van het sessiecookie van deze app (ADR-0026). */
    readonly cookie: string,
  ) {}

  /**
   * De gemeente van de sessie achter het cookie, voor de log (OnverwachteFoutFilter); undefined zonder sessie. Ververst
   * geen token en gooit niet.
   */
  gemeenteVan(verzoek: Verzoek): string | undefined {
    const id = leesCookies(cookieHeader(verzoek)).get(this.cookie);
    return id ? this.opslag.haal(id)?.gemeente : undefined;
  }

  /** De sessie met een access-token dat nog even geldig is; anders 401 en is de sessie weg. */
  async geldigeSessie(verzoek: Verzoek): Promise<{ id: string; sessie: Sessie }> {
    const id = leesCookies(cookieHeader(verzoek)).get(this.cookie);
    const sessie = id ? this.opslag.haal(id) : undefined;
    if (!id || !sessie) throw new UnauthorizedException();
    if (sessie.accessVerlooptOp - this.nu() > MARGE_MS) return { id, sessie };

    if (!sessie.refreshToken) {
      this.opslag.verwijder(id);
      throw new UnauthorizedException();
    }
    try {
      const tokens = await this.aanbieder.ververs(sessie.gemeente, sessie.refreshToken);
      const ververst: Sessie = {
        ...sessie,
        accessToken: tokens.accessToken,
        accessVerlooptOp: tokens.verlooptOp,
        refreshToken: tokens.refreshToken ?? sessie.refreshToken,
        idToken: tokens.idToken ?? sessie.idToken,
      };
      this.opslag.werkBij(id, ververst);
      return { id, sessie: ververst };
    } catch {
      this.opslag.verwijder(id);
      throw new UnauthorizedException();
    }
  }
}
