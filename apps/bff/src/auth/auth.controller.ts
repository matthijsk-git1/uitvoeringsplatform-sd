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
  Query,
  Req,
  Res,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { rolPastBijApp } from '../app-soort.js';
import { CONFIGURATIE, type Configuratie } from '../configuratie.js';
import { leesCookies, maakCookie, verwijderCookie } from '../sessie/cookies.js';
import { type SessieOpslag, TeVeelInlogpogingen } from '../sessie/sessie-opslag.js';
import { cookieHeader, SessieService, type Verzoek } from '../sessie/sessie.service.js';
import { adresNaInloggen, berichtUitVerzoek } from './doel-na-inloggen.js';
import { AANBIEDER, API, type Api, type Identiteitsaanbieder, INLOGLIMIET, OPSLAG, SESSIES } from './poorten.js';
import type { Snelheidslimiet } from './snelheidslimiet.js';

interface Antwoord {
  append(kop: string, waarde: string): void;
  redirect(status: number, url: string): void;
}

/** Het IP-adres van de afzender, zoals Express het ziet: achter een proxy volgens VERTROUWDE_PROXY_HOPS. */
interface VerzoekMetAfzender {
  readonly ip?: string | undefined;
  readonly socket?: { readonly remoteAddress?: string | undefined };
}

/** Inloggen, wie ben ik en uitloggen voor de werkplek of het portaal (ADR-0018, ADR-0026). */
@Controller('auth')
export class AuthController {
  readonly #secure: boolean;
  readonly #inlogCookie: string;
  readonly #sessieCookie: string;

  constructor(
    @Inject(CONFIGURATIE) private readonly configuratie: Configuratie,
    @Inject(AANBIEDER) private readonly aanbieder: Identiteitsaanbieder,
    @Inject(API) private readonly api: Api,
    @Inject(OPSLAG) private readonly opslag: SessieOpslag,
    @Inject(SESSIES) private readonly sessies: SessieService,
    @Inject(INLOGLIMIET) private readonly inloglimiet: Snelheidslimiet,
  ) {
    this.#secure = new URL(configuratie.appUrl).protocol === 'https:';
    this.#inlogCookie = configuratie.cookies.inlog;
    this.#sessieCookie = configuratie.cookies.sessie;
  }

  /**
   * Start een inlogpoging. Iedereen kan dit aanroepen, ook zonder account; daarom een limiet per
   * IP-adres (429) en een bovengrens op openstaande pogingen (503) (dreigingsmodel M4).
   */
  @Get('inloggen/:gemeente')
  async inloggen(
    @Param('gemeente') gemeente: string,
    // Alleen in het portaal: het bericht als doel na het inloggen, als getoetst ID (ADR-0031, aanvulling 2026-12-05).
    @Query('bericht') bericht: unknown,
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
      id = this.opslag.bewaarInlog({ ...inlog, bericht: berichtUitVerzoek(this.configuratie.app, bericht) });
    } catch (fout) {
      if (fout instanceof TeVeelInlogpogingen) throw new ServiceUnavailableException();
      throw fout;
    }
    // Lax: de terugkeer van de realm is een navigatie vanaf een andere site; Strict ging dan
    // niet mee. Alleen geldig op /auth/terug en tien minuten lang.
    antwoord.append(
      'Set-Cookie',
      maakCookie(this.#inlogCookie, id, {
        sameSite: 'Lax',
        pad: '/auth/terug',
        maxAgeSeconden: 600,
        secure: this.#secure,
      }),
    );
    antwoord.redirect(302, url.href);
  }

  @Get('terug')
  async terug(@Req() verzoek: Verzoek, @Res() antwoord: Antwoord): Promise<void> {
    const inlogId = leesCookies(cookieHeader(verzoek)).get(this.#inlogCookie);
    const inlog = inlogId ? this.opslag.neemInlog(inlogId) : undefined;
    antwoord.append(
      'Set-Cookie',
      verwijderCookie(this.#inlogCookie, { sameSite: 'Lax', pad: '/auth/terug', secure: this.#secure }),
    );
    if (!inlog) throw new BadRequestException('Geen geldige inlogpoging');

    // De parameters van de realm, op de redirect-URI die bij de realm bekend is.
    const callback = new URL(this.configuratie.redirectUri);
    callback.search = new URL(verzoek.url, 'http://bff.invalid').search;
    if (callback.searchParams.has('error')) {
      antwoord.redirect(302, `${this.configuratie.appUrl}/?inloggen=mislukt`);
      return;
    }

    let tokens;
    try {
      tokens = await this.aanbieder.wisselCode(inlog.gemeente, callback, inlog);
    } catch {
      throw new BadRequestException('Inloggen mislukt');
    }
    // Past de gebruiker bij deze app (ADR-0026)? De rollen zoals de API ze uit het token haalt; de
    // BFF leest zelf geen tokens. Zo niet: geen sessie, en de tokens zijn meteen weer weg.
    const ik = await this.api.ik(tokens.accessToken);
    if (ik.status !== 200 || !ik.lichaam || !rolPastBijApp(this.configuratie.app, ik.lichaam.rollen)) {
      antwoord.redirect(302, `${this.configuratie.appUrl}/?inloggen=geweigerd`);
      return;
    }
    // Een nieuw, eigen ID voor de sessie: nooit het ID van de inlogpoging (session fixation).
    const id = this.opslag.maak({
      gemeente: inlog.gemeente,
      accessToken: tokens.accessToken,
      accessVerlooptOp: tokens.verlooptOp,
      refreshToken: tokens.refreshToken,
      idToken: tokens.idToken,
    });
    antwoord.append('Set-Cookie', this.#maakSessieCookie(id));
    // De app zelf, of in het portaal het bericht uit de kennisgeving; nooit een adres uit het verzoek (KG12).
    antwoord.redirect(302, adresNaInloggen(this.configuratie.appUrl, inlog.bericht));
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
    const id = leesCookies(cookieHeader(verzoek)).get(this.#sessieCookie);
    const sessie = id ? this.opslag.haal(id) : undefined;
    if (id) this.opslag.verwijder(id);
    antwoord.append(
      'Set-Cookie',
      verwijderCookie(this.#sessieCookie, { sameSite: 'Strict', pad: '/', secure: this.#secure }),
    );
    if (!sessie) return { uitlogUrl: `${this.configuratie.appUrl}/` };
    return { uitlogUrl: (await this.aanbieder.uitlogUrl(sessie.gemeente, sessie.idToken)).href };
  }

  #maakSessieCookie(id: string): string {
    return maakCookie(this.#sessieCookie, id, {
      sameSite: 'Strict',
      pad: '/',
      maxAgeSeconden: 8 * 60 * 60,
      secure: this.#secure,
    });
  }
}
