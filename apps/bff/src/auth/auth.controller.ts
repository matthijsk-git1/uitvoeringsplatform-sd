import {
  BadRequestException,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { CONFIGURATIE, type Configuratie } from '../configuratie.js';
import { leesCookies, maakCookie, verwijderCookie } from '../sessie/cookies.js';
import { type SessieOpslag, TeVeelInlogpogingen } from '../sessie/sessie-opslag.js';
import { cookieHeader, SESSIE_COOKIE, SessieService, type Verzoek } from '../sessie/sessie.service.js';
import { AANBIEDER, API, type Api, type Identiteitsaanbieder, INLOGLIMIET, OPSLAG, SESSIES } from './poorten.js';
import type { Snelheidslimiet } from './snelheidslimiet.js';

const INLOG_COOKIE = 'werkplek_inlog';

interface Antwoord {
  append(kop: string, waarde: string): void;
  redirect(status: number, url: string): void;
}

/** Het IP-adres van de afzender, zoals Express het ziet: achter een proxy volgens VERTROUWDE_PROXY_HOPS. */
interface VerzoekMetAfzender {
  readonly ip?: string | undefined;
  readonly socket?: { readonly remoteAddress?: string | undefined };
}

/** Inloggen, wie ben ik en uitloggen voor de werkplek (ADR-0018). */
@Controller('auth')
export class AuthController {
  readonly #secure: boolean;

  constructor(
    @Inject(CONFIGURATIE) private readonly configuratie: Configuratie,
    @Inject(AANBIEDER) private readonly aanbieder: Identiteitsaanbieder,
    @Inject(API) private readonly api: Api,
    @Inject(OPSLAG) private readonly opslag: SessieOpslag,
    @Inject(SESSIES) private readonly sessies: SessieService,
    @Inject(INLOGLIMIET) private readonly inloglimiet: Snelheidslimiet,
  ) {
    this.#secure = new URL(configuratie.werkplekUrl).protocol === 'https:';
  }

  /**
   * Start een inlogpoging. Iedereen kan dit aanroepen, ook zonder account; daarom een limiet per
   * IP-adres (429) en een bovengrens op openstaande pogingen (503) (dreigingsmodel M4).
   */
  @Get('inloggen/:gemeente')
  async inloggen(
    @Param('gemeente') gemeente: string,
    @Req() verzoek: VerzoekMetAfzender,
    @Res() antwoord: Antwoord,
  ): Promise<void> {
    // Alleen een gemeente uit GEMEENTEN; de keuze bepaalt de realm, niet de toegang (ADR-0018).
    if (!this.configuratie.gemeenten.some((g) => g.gemeente === gemeente)) throw new NotFoundException();
    const afzender = verzoek.ip ?? verzoek.socket?.remoteAddress ?? 'onbekend';
    if (!this.inloglimiet.mag(afzender)) {
      antwoord.append('Retry-After', String(this.inloglimiet.wachttijdSeconden(afzender)));
      throw new HttpException('Te veel inlogpogingen', HttpStatus.TOO_MANY_REQUESTS);
    }
    const { url, inlog } = await this.aanbieder.nieuweInlog(gemeente);
    let id: string;
    try {
      id = this.opslag.bewaarInlog(inlog);
    } catch (fout) {
      if (fout instanceof TeVeelInlogpogingen) throw new ServiceUnavailableException();
      throw fout;
    }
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
    antwoord.append(
      'Set-Cookie',
      verwijderCookie(INLOG_COOKIE, { sameSite: 'Lax', pad: '/auth/terug', secure: this.#secure }),
    );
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
    const { sessie } = await this.sessies.geldigeSessie(verzoek);
    const { status, lichaam } = await this.api.ik(sessie.accessToken);
    if (status === 401) throw new UnauthorizedException();
    if (status !== 200 || !lichaam) throw new BadRequestException();
    return { gemeente: lichaam.gemeente, rollen: lichaam.rollen };
  }

  @Post('uitloggen')
  @HttpCode(200)
  async uitloggen(
    @Req() verzoek: Verzoek,
    @Res({ passthrough: true }) antwoord: Antwoord,
  ): Promise<{ uitlogUrl: string }> {
    const id = leesCookies(cookieHeader(verzoek)).get(SESSIE_COOKIE);
    const sessie = id ? this.opslag.haal(id) : undefined;
    if (id) this.opslag.verwijder(id);
    antwoord.append(
      'Set-Cookie',
      verwijderCookie(SESSIE_COOKIE, { sameSite: 'Strict', pad: '/', secure: this.#secure }),
    );
    if (!sessie) return { uitlogUrl: `${this.configuratie.werkplekUrl}/` };
    return { uitlogUrl: (await this.aanbieder.uitlogUrl(sessie.gemeente, sessie.idToken)).href };
  }

  #sessieCookie(id: string): string {
    return maakCookie(SESSIE_COOKIE, id, {
      sameSite: 'Strict',
      pad: '/',
      maxAgeSeconden: 8 * 60 * 60,
      secure: this.#secure,
    });
  }
}
