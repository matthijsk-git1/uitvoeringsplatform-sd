import {
  type ArgumentsHost,
  Catch,
  HttpException,
  type HttpServer,
  HttpStatus,
  IntrinsicException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { GEEN_GEMEENTE, logFout } from './log.js';

// Hetzelfde filter als in de API (`apps/api/src/log/onverwachte-fout.filter.ts`; besluit B9, #196 punt 3), zonder
// `MeldingBezet`: dat is een fout van de API, die de BFF als 503 doorgeeft. De tekst die NestJS bij een onverwachte
// fout naar de client stuurt; de unittest vergelijkt elk antwoord met dat van een app zonder dit filter.
const ONBEKENDE_FOUT = 'Internal server error';

export interface FoutVerzoek {
  readonly method?: string;
  readonly route?: { path?: unknown };
  readonly url: string;
  readonly headers: Record<string, string | string[] | undefined>;
}

/** De gemeente van het verzoek uit de sessie, of undefined zonder (geldige) sessie. Nooit uit de URL. */
export type GemeenteVanVerzoek = (verzoek: FoutVerzoek) => string | undefined;

// De route als patroon (`/api/*pad`), niet de URL: die kan een ID of een zoekterm bevatten.
const routeVan = (verzoek: FoutVerzoek): string =>
  typeof verzoek.route?.path === 'string' ? verzoek.route.path : 'onbekende route';

/**
 * Logt een onverwachte fout met de gemeente en de foutnaam (ADR-0003, dreigingsmodel I7). Een HttpException
 * (401, 403, 404, 502, 504, ...) gaat ongewijzigd naar NestJS en komt niet in de log. Voor de rest stuurt het filter
 * hetzelfde antwoord als NestJS, maar logt het zelf: NestJS zou de melding en de stack loggen, en die kunnen een
 * waarde uit een antwoord van Keycloak of de API bevatten.
 */
@Catch()
export class OnverwachteFoutFilter extends BaseExceptionFilter {
  constructor(
    applicationRef: HttpServer,
    private readonly gemeenteVan: GemeenteVanVerzoek,
  ) {
    super(applicationRef);
  }

  override catch(fout: unknown, host: ArgumentsHost): void {
    if (fout instanceof HttpException || host.getType() !== 'http' || this.applicationRef === undefined) {
      super.catch(fout, host);
      return;
    }
    this.handleUnknownError(fout, host, this.applicationRef);
  }

  /** Hetzelfde antwoord als `BaseExceptionFilter.handleUnknownError`; alleen de log is anders. */
  override handleUnknownError(fout: unknown, host: ArgumentsHost, applicationRef: HttpServer): void {
    const body = this.isHttpError(fout)
      ? { statusCode: fout.statusCode, message: this.getHttpErrorMessage(fout) }
      : { statusCode: HttpStatus.INTERNAL_SERVER_ERROR, message: ONBEKENDE_FOUT };
    const antwoord: unknown = host.getArgByIndex(1);
    if (!applicationRef.isHeadersSent(antwoord)) {
      applicationRef.reply(antwoord, body, body.statusCode);
    } else {
      applicationRef.end(antwoord);
    }
    if (fout instanceof IntrinsicException) return;

    const verzoek = host.switchToHttp().getRequest<FoutVerzoek>();
    let gemeente: string = GEEN_GEMEENTE;
    try {
      gemeente = this.gemeenteVan(verzoek) ?? GEEN_GEMEENTE;
    } catch {
      // Zonder te lezen sessie blijft het "-"; de fout zelf gaat voor.
    }
    logFout(gemeente, `onverwachte fout bij ${verzoek.method ?? '?'} ${routeVan(verzoek)}`, fout);
  }
}
