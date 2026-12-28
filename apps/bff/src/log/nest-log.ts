import type { LoggerService } from '@nestjs/common';
import { GEEN_GEMEENTE, log } from './log.js';

/**
 * Wat NestJS zelf logt, in dezelfde vorm als de rest (AUD-009), zoals in de API. Een fout bij het opstarten houdt haar melding, want die zegt
 * welke instelling ontbreekt. Een fout in een verzoek komt hier niet: die gaat via `onverwachte-fout.filter.ts`, zonder melding.
 */
export class NestLog implements LoggerService {
  log(bericht: unknown): void {
    log.info(GEEN_GEMEENTE, tekstVan(bericht));
  }

  warn(bericht: unknown): void {
    log.waarschuwing(GEEN_GEMEENTE, tekstVan(bericht));
  }

  error(bericht: unknown): void {
    log.fout(GEEN_GEMEENTE, tekstVan(bericht), ...(bericht instanceof Error ? ([bericht] as const) : []));
  }

  fatal(bericht: unknown): void {
    this.error(bericht);
  }
}

const tekstVan = (bericht: unknown): string => (bericht instanceof Error ? bericht.message : String(bericht));
