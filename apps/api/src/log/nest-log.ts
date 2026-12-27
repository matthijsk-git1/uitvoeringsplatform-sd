import type { LoggerService } from '@nestjs/common';
import { GEEN_GEMEENTE, log, type Log } from './log.js';

/**
 * Wat NestJS zelf logt, in dezelfde vorm als de rest (AUD-009): vooral de regels bij het opstarten. Een fout bij het opstarten houdt haar melding,
 * want die zegt welke instelling ontbreekt, en dan is er nog geen verzoek. Een fout in een verzoek komt hier niet: die gaat via
 * `onverwachte-fout.filter.ts`, zonder melding.
 */
export class NestLog implements LoggerService {
  constructor(private readonly logboek: Log = log) {}

  log(bericht: unknown): void {
    this.logboek.info(GEEN_GEMEENTE, tekstVan(bericht));
  }

  warn(bericht: unknown): void {
    this.logboek.waarschuwing(GEEN_GEMEENTE, tekstVan(bericht));
  }

  error(bericht: unknown): void {
    this.logboek.fout(GEEN_GEMEENTE, tekstVan(bericht), ...(bericht instanceof Error ? ([bericht] as const) : []));
  }

  fatal(bericht: unknown): void {
    this.error(bericht);
  }
}

const tekstVan = (bericht: unknown): string => (bericht instanceof Error ? bericht.message : String(bericht));
