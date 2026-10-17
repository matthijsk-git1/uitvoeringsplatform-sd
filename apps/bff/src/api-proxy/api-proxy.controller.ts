import { All, BadGatewayException, Controller, GatewayTimeoutException, Inject, Req, Res } from '@nestjs/common';
import { CONFIGURATIE, type Configuratie } from '../configuratie.js';
import { SESSIES } from '../auth/poorten.js';
import type { SessieService, Verzoek } from '../sessie/sessie.service.js';

/** Headers van de browser die mee mogen naar de API. Nooit cookie, authorization of x-werkplek. */
const MEE_NAAR_API = ['accept', 'accept-language', 'content-type'];
/** Headers van de API die mee mogen naar de browser. Geen set-cookie of interne headers. */
const MEE_NAAR_BROWSER = ['content-type'];

const TIMEOUT_MS = 10_000;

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
 * toegang; de BFF voegt alleen het token toe en filtert headers.
 */
@Controller('api')
export class ApiProxyController {
  readonly #api: URL;

  constructor(
    @Inject(CONFIGURATIE) configuratie: Configuratie,
    @Inject(SESSIES) private readonly sessies: SessieService,
  ) {
    this.#api = new URL(configuratie.apiUrl);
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

    const headers = new Headers({ authorization: `Bearer ${sessie.accessToken}` });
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
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (fout) {
      if (fout instanceof DOMException && fout.name === 'TimeoutError') throw new GatewayTimeoutException();
      throw new BadGatewayException();
    }

    antwoord.status(uit.status);
    for (const naam of MEE_NAAR_BROWSER) {
      const waarde = uit.headers.get(naam);
      if (waarde) antwoord.setHeader(naam, waarde);
    }
    antwoord.end(Buffer.from(await uit.arrayBuffer()));
  }
}
