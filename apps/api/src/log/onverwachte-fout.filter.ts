import {
  type ArgumentsHost,
  Catch,
  HttpException,
  type HttpServer,
  HttpStatus,
  IntrinsicException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { VerzoekMetGebruiker } from '../authenticatie/decorators.js';
import { GEEN_GEMEENTE, log } from './log.js';

// De tekst die NestJS bij een onverwachte fout naar de client stuurt (`MESSAGES.UNKNOWN_EXCEPTION_MESSAGE`). De
// unittest vergelijkt elk antwoord met dat van een app zonder dit filter.
const ONBEKENDE_FOUT = 'Internal server error';

interface Verzoek extends VerzoekMetGebruiker {
  method?: string;
  route?: { path?: unknown };
}

/**
 * Logt een onverwachte fout met de gemeente en de foutnaam (ADR-0003, dreigingsmodel I7). Een HttpException
 * (401, 403, 404, 422, ...) gaat ongewijzigd naar NestJS en komt niet in de log. Voor de rest stuurt het filter
 * hetzelfde antwoord als NestJS, maar logt het zelf: NestJS zou de melding en de stack loggen, en een databasefout
 * kan daarin een waarde bevatten. Het filter logt dus dezelfde fouten als NestJS, alleen zonder inhoud.
 */
@Catch()
export class OnverwachteFoutFilter extends BaseExceptionFilter {
  override catch(fout: unknown, host: ArgumentsHost): void {
    if (fout instanceof HttpException || host.getType() !== 'http') {
      super.catch(fout, host);
      return;
    }
    const applicationRef = this.httpAdapterHost?.httpAdapter;
    if (applicationRef === undefined) {
      super.catch(fout, host);
      return;
    }
    this.handleUnknownError(fout, host, applicationRef);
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

    // De gemeente uit het token, zoals de rest van de API (ADR-0014); zonder geldig token "-". De route als
    // patroon (`/meldingen/:id`), niet de URL: die kan een ID of een zoekterm bevatten.
    const verzoek = host.switchToHttp().getRequest<Verzoek>();
    const route = typeof verzoek.route?.path === 'string' ? verzoek.route.path : 'onbekende route';
    log.fout(
      verzoek.gebruiker?.gemeente ?? GEEN_GEMEENTE,
      `onverwachte fout bij ${verzoek.method ?? '?'} ${route}`,
      fout,
    );
  }
}
