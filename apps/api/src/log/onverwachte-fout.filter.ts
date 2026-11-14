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
import { MeldingBezet } from '../wmo-melding/application/melding-bezet.js';
import { GEEN_GEMEENTE, log } from './log.js';

// De tekst die NestJS bij een onverwachte fout naar de client stuurt (`MESSAGES.UNKNOWN_EXCEPTION_MESSAGE`). De
// unittest vergelijkt elk antwoord met dat van een app zonder dit filter.
const ONBEKENDE_FOUT = 'Internal server error';

interface Verzoek extends VerzoekMetGebruiker {
  method?: string;
  route?: { path?: unknown };
}

/** Na hoeveel seconden een client het opnieuw kan proberen bij `MeldingBezet` (ADR-0033, aanvulling 2026-11-14). */
const OPNIEUW_NA_SECONDEN = 2;

// De route als patroon (`/meldingen/:id`), niet de URL: die kan een ID of een zoekterm bevatten.
const routeVan = (verzoek: Verzoek): string =>
  typeof verzoek.route?.path === 'string' ? verzoek.route.path : 'onbekende route';

/**
 * Logt een onverwachte fout met de gemeente en de foutnaam (ADR-0003, dreigingsmodel I7). Een HttpException
 * (401, 403, 404, 422, ...) gaat ongewijzigd naar NestJS en komt niet in de log. Voor de rest stuurt het filter
 * hetzelfde antwoord als NestJS, maar logt het zelf: NestJS zou de melding en de stack loggen, en een databasefout
 * kan daarin een waarde bevatten. Het filter logt dus dezelfde fouten als NestJS, alleen zonder inhoud.
 * Eén uitzondering: `MeldingBezet` (een lock_timeout) wordt 503 met `Retry-After` (ADR-0033, aanvulling 2026-11-14).
 */
@Catch()
export class OnverwachteFoutFilter extends BaseExceptionFilter {
  override catch(fout: unknown, host: ArgumentsHost): void {
    if (fout instanceof MeldingBezet && host.getType() === 'http') {
      this.bezet(host);
      return;
    }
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

  /**
   * Een lock_timeout (ADR-0033, aanvulling 2026-11-14): 503 met `Retry-After: 2`. Niet 409: er is niets fout aan
   * het verzoek, het kan zo opnieuw. Geen nieuwe poging hier: die houdt de pool juist langer vast. De use case
   * schreef de auditregel al; in de log alleen een waarschuwing met de gemeente en de route.
   */
  private bezet(host: ArgumentsHost): void {
    const verzoek = host.switchToHttp().getRequest<Verzoek>();
    const antwoord = host.switchToHttp().getResponse<{
      setHeader(naam: string, waarde: string): unknown;
      status(code: number): { json(body: unknown): unknown };
    }>();
    antwoord.setHeader('Retry-After', String(OPNIEUW_NA_SECONDEN));
    antwoord
      .status(HttpStatus.SERVICE_UNAVAILABLE)
      .json({ statusCode: HttpStatus.SERVICE_UNAVAILABLE, message: 'Even bezet, probeer het zo opnieuw' });
    log.waarschuwing(
      verzoek.gebruiker?.gemeente ?? GEEN_GEMEENTE,
      `melding bezet (lock_timeout) bij ${verzoek.method ?? '?'} ${routeVan(verzoek)}`,
    );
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
    log.fout(
      verzoek.gebruiker?.gemeente ?? GEEN_GEMEENTE,
      `onverwachte fout bij ${verzoek.method ?? '?'} ${routeVan(verzoek)}`,
      fout,
    );
  }
}
