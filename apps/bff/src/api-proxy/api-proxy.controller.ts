import {
  All,
  BadGatewayException,
  Controller,
  GatewayTimeoutException,
  Inject,
  NotFoundException,
  Req,
  Res,
} from '@nestjs/common';
import { type App, padPastBijApp } from '../app-soort.js';
import { CONFIGURATIE, type Configuratie } from '../configuratie.js';
import { SESSIES } from '../auth/poorten.js';
import { log } from '../log/log.js';
import { huidigVerzoek, VERZOEKKOP } from '../log/verzoeknummer.js';
import type { SessieService, Verzoek } from '../sessie/sessie.service.js';

/** Headers van de browser die mee mogen naar de API. Nooit cookie, authorization of x-werkplek. */
const MEE_NAAR_API = ['accept', 'accept-language', 'content-type'];
/**
 * Headers van de API die mee mogen naar de browser. Nooit set-cookie of interne headers. Bij een document
 * (ADR-0030, DOC5): altijd als bijlage, niet in de pagina, niet als ander type geraden (nosniff), en niet
 * in een cache. Bij een 503 omdat de melding even bezet is: `retry-after` (ADR-0033, aanvulling 2026-11-14). De
 * BFF probeert het niet zelf opnieuw.
 */
const MEE_NAAR_BROWSER = [
  'content-type',
  'retry-after',
  'content-disposition',
  'x-content-type-options',
  'content-security-policy',
  'cache-control',
];

/** Hoe lang de BFF op de API wacht; daarna 504 (ADR-0018). */
export const TIMEOUT_MS = 10_000;

/**
 * Op de routes met de grote body (7 MB; ADR-0030, aanvulling 2026-12-04; besluit B3, #265) wacht de BFF langer:
 * een document van 5 MB kan er langer dan 10 seconden over doen, en na een 504 werkt de API gewoon door. Probeert de
 * consulent het dan opnieuw, dan staat er een tweede document dat door Object Lock niet weg kan. Onder de 60
 * seconden die nginx standaard op de BFF wacht (`proxy_read_timeout` staat niet in het template van werkplek en
 * portaal), zodat de BFF eerst een 504 geeft en niet nginx. Dezelfde routes als `GROTE_ROUTES` met de grens van
 * 7 MB in `app-instellingen.ts`.
 */
export const GROTE_TIMEOUT_MS = 45_000;

const GROTE_ROUTES_TIMEOUT: Readonly<Record<App, RegExp>> = {
  werkplek: /^\/(meldingen|jeugd\/aanvragen)\/[^/]+\/documenten\/?$/,
  portaal: /^\/portaal\/(meldingen\/[^/]+\/persoonlijk-plan|inkomen\/aanvragen\/[^/]+\/documenten)\/?$/,
};

/** De time-out voor dit verzoek naar de API: ruimer alleen op de grote route van deze app, en alleen bij POST. */
export function timeoutVoor(app: App, methode: string, pad: string): number {
  return methode === 'POST' && GROTE_ROUTES_TIMEOUT[app].test(pad) ? GROTE_TIMEOUT_MS : TIMEOUT_MS;
}

interface ProxyVerzoek extends Verzoek {
  readonly method: string;
  readonly originalUrl: string;
  readonly body?: unknown;
}
interface ProxyAntwoord {
  status(code: number): ProxyAntwoord;
  setHeader(kop: string, waarde: string): void;
  end(lichaam?: Buffer): void;
}

const kop = (verzoek: Verzoek, naam: string): string | undefined => {
  const waarde = verzoek.headers[naam];
  return Array.isArray(waarde) ? waarde.join(', ') : waarde;
};

/**
 * /api/* naar de API, met het bearer-token uit de sessie (ADR-0018). De API beslist over
 * toegang; de BFF voegt het token toe, filtert headers en laat per app alleen de eigen routes door
 * (ADR-0026).
 */
@Controller('api')
export class ApiProxyController {
  readonly #api: URL;
  readonly #app: App;

  constructor(
    @Inject(CONFIGURATIE) configuratie: Configuratie,
    @Inject(SESSIES) private readonly sessies: SessieService,
  ) {
    this.#api = new URL(configuratie.apiUrl);
    this.#app = configuratie.app;
  }

  @All('*pad')
  async doorzetten(@Req() verzoek: ProxyVerzoek, @Res() antwoord: ProxyAntwoord): Promise<void> {
    const { sessie } = await this.sessies.geldigeSessie(verzoek);

    // Plak het pad achter de API-URL; nooit new URL(pad, basis), want //andere-host zou dan de
    // host vervangen. Daarna controleren dat de origin nog die van de API is.
    const doel = new URL(
      `${this.#api.origin}${this.#api.pathname.replace(/\/$/, '')}${verzoek.originalUrl.slice('/api'.length)}`,
    );
    if (doel.origin !== this.#api.origin) throw new BadGatewayException();
    // Na het normaliseren door de URL-parser (ook %2e%2e): alleen de routes van deze app.
    const basis = this.#api.pathname.replace(/\/$/, '');
    const pad = doel.pathname.slice(basis.length);
    if (!doel.pathname.startsWith(basis) || !padPastBijApp(this.#app, pad)) {
      throw new NotFoundException();
    }

    const headers = new Headers({ authorization: `Bearer ${sessie.accessToken}` });
    const nummer = huidigVerzoek();
    if (nummer !== undefined) headers.set(VERZOEKKOP, nummer);
    for (const naam of MEE_NAAR_API) {
      const waarde = kop(verzoek, naam);
      if (waarde) headers.set(naam, waarde);
    }
    const heeftLichaam =
      !['GET', 'HEAD'].includes(verzoek.method) &&
      verzoek.body !== undefined &&
      Object.keys(verzoek.body as object).length > 0;

    let uit: Response;
    try {
      uit = await fetch(doel, {
        method: verzoek.method,
        headers,
        body: heeftLichaam ? JSON.stringify(verzoek.body) : null,
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutVoor(this.#app, verzoek.method, pad)),
      });
    } catch (fout) {
      // Een HttpException komt niet in de log, en de API weet hier misschien van niets. Dus hier, met het nummer (AUD-009).
      const teLaat = fout instanceof DOMException && fout.name === 'TimeoutError';
      log.fout(sessie.gemeente, `de API gaf ${teLaat ? 'niet op tijd' : 'geen'} antwoord bij ${verzoek.method}`, fout);
      throw teLaat ? new GatewayTimeoutException() : new BadGatewayException();
    }

    antwoord.status(uit.status);
    for (const naam of MEE_NAAR_BROWSER) {
      const waarde = uit.headers.get(naam);
      if (waarde) antwoord.setHeader(naam, waarde);
    }
    antwoord.end(Buffer.from(await uit.arrayBuffer()));
  }
}
