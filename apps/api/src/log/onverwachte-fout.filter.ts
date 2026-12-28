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
import { isQueryTeLang } from '../bezet/lock-timeout.js';
import { MeldingBezet } from '../bezet/melding-bezet.js';
import { SchemaLooptAchter } from '../gemeente/beschikbaarheid.js';
import { DatabaseOnbereikbaar } from '../gemeente/gemeente-databases.js';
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
/** Bij een lock en bij een query die te lang duurde: er is niets fout aan het verzoek. */
const EVEN_BEZET = 'Even bezet, probeer het zo opnieuw';
/**
 * Na hoeveel seconden een client het opnieuw kan proberen als de gemeente niet te bedienen is, of als een query te lang duurde. Bij die
 * query niet eerder: dezelfde trage query meteen nog eens houdt de volgende verbinding bezet.
 */
const NIET_BESCHIKBAAR_SECONDEN = 30;

// De route als patroon (`/meldingen/:id`), niet de URL: die kan een ID of een zoekterm bevatten.
const routeVan = (verzoek: Verzoek): string =>
  typeof verzoek.route?.path === 'string' ? verzoek.route.path : 'onbekende route';

/**
 * Logt een onverwachte fout met de gemeente en de foutnaam (ADR-0003, dreigingsmodel I7). Een HttpException
 * (401, 403, 404, 422, ...) gaat ongewijzigd naar NestJS en komt niet in de log. Voor de rest stuurt het filter
 * hetzelfde antwoord als NestJS, maar logt het zelf: NestJS zou de melding en de stack loggen, en een databasefout
 * kan daarin een waarde bevatten. Het filter logt dus dezelfde fouten als NestJS, alleen zonder inhoud.
 * Drie uitzonderingen, elk 503 met `Retry-After`: `MeldingBezet` (een lock_timeout; ADR-0033, aanvulling 2026-11-14), een query die te
 * lang duurde (ADR-0033, aanvulling 2026-12-25; AUD-049), en `DatabaseOnbereikbaar` en `SchemaLooptAchter` (deze gemeente is nu niet te bedienen; ADR-0014, aanvulling 2026-12-23).
 */
@Catch()
export class OnverwachteFoutFilter extends BaseExceptionFilter {
  override catch(fout: unknown, host: ArgumentsHost): void {
    if (fout instanceof MeldingBezet && host.getType() === 'http') {
      this.bezet(host);
      return;
    }
    if (isQueryTeLang(fout) && host.getType() === 'http') {
      this.teLang(fout, host);
      return;
    }
    if ((fout instanceof DatabaseOnbereikbaar || fout instanceof SchemaLooptAchter) && host.getType() === 'http') {
      this.nietBeschikbaar(fout, host);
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
    const verzoek = this.antwoord503(host, OPNIEUW_NA_SECONDEN, EVEN_BEZET);
    log.waarschuwing(
      verzoek.gebruiker?.gemeente ?? GEEN_GEMEENTE,
      `melding bezet (lock_timeout) bij ${verzoek.method ?? '?'} ${routeVan(verzoek)}`,
    );
  }

  /**
   * Postgres stopte een query na `statement_timeout` (AUD-049). De transactie is teruggedraaid. Anders dan bij een lock is er geen auditregel,
   * zoals bij elke andere databasefout: er is niets gelezen, gewijzigd of geweigerd. Wel een fout in de log, want een query van dertig
   * seconden is iets om uit te zoeken.
   */
  private teLang(fout: unknown, host: ArgumentsHost): void {
    const verzoek = this.antwoord503(host, NIET_BESCHIKBAAR_SECONDEN, EVEN_BEZET);
    log.fout(
      verzoek.gebruiker?.gemeente ?? GEEN_GEMEENTE,
      `query duurde te lang en is gestopt bij ${verzoek.method ?? '?'} ${routeVan(verzoek)}`,
      fout,
    );
  }

  /**
   * De database van deze gemeente geeft geen verbinding, of haar schema loopt achter (AUD-007, AUD-048). Alleen wie met een geldig
   * token van die gemeente komt, krijgt dit antwoord, en het zegt niet waarom. Een schema dat achterloopt staat al in de log
   * (`Beschikbaarheid`), dus daar komt geen regel per verzoek bij.
   */
  private nietBeschikbaar(fout: DatabaseOnbereikbaar | SchemaLooptAchter, host: ArgumentsHost): void {
    const verzoek = this.antwoord503(host, NIET_BESCHIKBAAR_SECONDEN, 'Nu niet beschikbaar, probeer het later opnieuw');
    if (fout instanceof SchemaLooptAchter) return;
    log.fout(
      verzoek.gebruiker?.gemeente ?? GEEN_GEMEENTE,
      `database onbereikbaar bij ${verzoek.method ?? '?'} ${routeVan(verzoek)}`,
      fout,
    );
  }

  private antwoord503(host: ArgumentsHost, opnieuwNa: number, message: string): Verzoek {
    const antwoord = host.switchToHttp().getResponse<{
      setHeader(naam: string, waarde: string): unknown;
      status(code: number): { json(body: unknown): unknown };
    }>();
    antwoord.setHeader('Retry-After', String(opnieuwNa));
    antwoord.status(HttpStatus.SERVICE_UNAVAILABLE).json({ statusCode: HttpStatus.SERVICE_UNAVAILABLE, message });
    return host.switchToHttp().getRequest<Verzoek>();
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
