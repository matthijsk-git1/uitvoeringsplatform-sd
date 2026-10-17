import { BadRequestException, Controller, Get, HttpCode, Inject, NotFoundException, Param, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import { CONFIGURATIE, type Configuratie } from '../configuratie.js';
import { leesCookies, maakCookie, verwijderCookie } from '../sessie/cookies.js';
import type { Sessie, SessieOpslag } from '../sessie/sessie-opslag.js';
import { AANBIEDER, API, type Api, type Identiteitsaanbieder, KLOK, OPSLAG } from './poorten.js';

export const SESSIE_COOKIE = 'werkplek_sessie';
const INLOG_COOKIE = 'werkplek_inlog';

/** Ververs het access-token als het binnen zoveel ms verloopt. */
const MARGE_MS = 30_000;

interface Verzoek {
  readonly url: string;
  readonly headers: Record<string, string | string[] | undefined>;
}
interface Antwoord {
  append(kop: string, waarde: string): void;
  redirect(status: number, url: string): void;
}

const cookieHeader = (verzoek: Verzoek): string | undefined => {
  const waarde = verzoek.headers['cookie'];
  return Array.isArray(waarde) ? waarde.join('; ') : waarde;
};

/** Inloggen, wie ben ik en uitloggen voor de werkplek (ADR-0018). */
@Controller('auth')
export class AuthController {
  readonly #secure: boolean;

  constructor(
    @Inject(CONFIGURATIE) private readonly configuratie: Configuratie,
    @Inject(AANBIEDER) private readonly aanbieder: Identiteitsaanbieder,
    @Inject(API) private readonly api: Api,
    @Inject(OPSLAG) private readonly opslag: SessieOpslag,
    @Inject(KLOK) private readonly nu: () => number,
  ) {
    this.#secure = new URL(configuratie.werkplekUrl).protocol === 'https:';
  }

  @Get('inloggen/:gemeente')
  async inloggen(@Param('gemeente') gemeente: string, @Res() antwoord: Antwoord): Promise<void> {
    // Alleen een gemeente uit GEMEENTEN; de keuze bepaalt de realm, niet de toegang (ADR-0018).
    if (!this.configuratie.gemeenten.some((g) => g.gemeente === gemeente)) throw new NotFoundException();
    const { url, inlog } = await this.aanbieder.nieuweInlog(gemeente);
    const id = this.opslag.bewaarInlog(inlog);
    // Lax: de terugkeer van de realm is een navigatie vanaf een andere site; Strict ging dan
    // niet mee. Alleen geldig op /auth/terug en tien minuten lang.
    antwoord.append(
      'Set-Cookie',
      maakCookie(INLOG_COOKIE, id, { sameSite: 'Lax', pad: '/auth/terug', maxAgeSeconden: 600, secure: this.#secure }),
    );
    antwoord.redirect(302, url.href);
  }

  @Get('terug')
  async terug(@Req() verzoek: Verzoek, @Res() antwoord: Antwoord): Promise<void> {
    const inlogId = leesCookies(cookieHeader(verzoek)).get(INLOG_COOKIE);
    const inlog = inlogId ? this.opslag.neemInlog(inlogId) : undefined;
    antwoord.append('Set-Cookie', verwijderCookie(INLOG_COOKIE, { sameSite: 'Lax', pad: '/auth/terug', secure: this.#secure }));
    if (!inlog) throw new BadRequestException('Geen geldige inlogpoging');

    // De parameters van de realm, op de redirect-URI die bij de realm bekend is.
    const callback = new URL(this.configuratie.redirectUri);
    callback.search = new URL(verzoek.url, 'http://bff.invalid').search;
    if (callback.searchParams.has('error')) {
      antwoord.redirect(302, `${this.configuratie.werkplekUrl}/?inloggen=mislukt`);
      return;
    }

    let tokens;
    try {
      tokens = await this.aanbieder.wisselCode(inlog.gemeente, callback, inlog);
    } catch {
      throw new BadRequestException('Inloggen mislukt');
    }
    // Een nieuw, eigen ID voor de sessie: nooit het ID van de inlogpoging (session fixation).
    const id = this.opslag.maak({
      gemeente: inlog.gemeente,
      accessToken: tokens.accessToken,
      accessVerlooptOp: tokens.verlooptOp,
      refreshToken: tokens.refreshToken,
      idToken: tokens.idToken,
    });
    antwoord.append('Set-Cookie', this.#sessieCookie(id));
    antwoord.redirect(302, `${this.configuratie.werkplekUrl}/`);
  }

  /** Gemeente en rollen zoals de API ze uit het token haalt; geen tokens naar de browser. */
  @Get('ik')
  async ik(@Req() verzoek: Verzoek): Promise<{ gemeente: string; rollen: readonly string[] }> {
    const { sessie } = await this.#geldigeSessie(verzoek);
    const { status, lichaam } = await this.api.ik(sessie.accessToken);
    if (status === 401) throw new UnauthorizedException();
    if (status !== 200 || !lichaam) throw new BadRequestException();
    return { gemeente: lichaam.gemeente, rollen: lichaam.rollen };
  }

  @Post('uitloggen')
  @HttpCode(200)
  async uitloggen(@Req() verzoek: Verzoek, @Res({ passthrough: true }) antwoord: Antwoord): Promise<{ uitlogUrl: string }> {
    const id = leesCookies(cookieHeader(verzoek)).get(SESSIE_COOKIE);
    const sessie = id ? this.opslag.haal(id) : undefined;
    if (id) this.opslag.verwijder(id);
    antwoord.append('Set-Cookie', verwijderCookie(SESSIE_COOKIE, { sameSite: 'Strict', pad: '/', secure: this.#secure }));
    if (!sessie) return { uitlogUrl: `${this.configuratie.werkplekUrl}/` };
    return { uitlogUrl: (await this.aanbieder.uitlogUrl(sessie.gemeente, sessie.idToken)).href };
  }

  /** De sessie uit het cookie, met een access-token dat nog even geldig is. Anders 401. */
  async #geldigeSessie(verzoek: Verzoek): Promise<{ id: string; sessie: Sessie }> {
    const id = leesCookies(cookieHeader(verzoek)).get(SESSIE_COOKIE);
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

  #sessieCookie(id: string): string {
    return maakCookie(SESSIE_COOKIE, id, { sameSite: 'Strict', pad: '/', maxAgeSeconden: 8 * 60 * 60, secure: this.#secure });
  }
}
