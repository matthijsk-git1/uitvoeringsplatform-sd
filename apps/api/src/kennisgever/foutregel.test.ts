import { describe, expect, it } from 'vitest';
import { stopregel } from './foutregel.js';

// Synthetisch adres; het mag nooit in de log komen (dreigingsmodel KG3). De regel bij een mislukte ronde gaat via
// de logfunctie; die tests staan in `log/log.test.ts`.
const ADRES = 'test-inwoner@voorbeeld.example';

class SmtpFout extends Error {
  readonly code = 'EENVELOPE';
  constructor() {
    super(`Can't send mail - all recipients were rejected: 550 ${ADRES}`);
    this.name = 'SmtpFout';
  }
}

describe('de regel in de log als het proces stopt', () => {
  it('begint met "-" (geen gemeente), noemt de soort, de naam, de code en de plek, niet de melding', () => {
    const regel = stopregel('uncaughtException', new SmtpFout());

    expect(regel.split('\n')[0]).toBe('-: kennisgever: gestopt na uncaughtException: SmtpFout (EENVELOPE)');
    expect(regel).toMatch(/\n\s+at /);
    expect(regel).not.toContain(ADRES);
    expect(regel).not.toContain('recipients');
  });

  it('een melding over meer regels, ook een die op een plek lijkt, komt er niet in', () => {
    const fout = new Error(`eerste regel\n    at ${ADRES}`);

    expect(stopregel('uncaughtException', fout)).not.toContain(ADRES);
  });

  it('een niet-Error: alleen de soort', () => {
    expect(stopregel('unhandledRejection', `weg: ${ADRES}`)).toBe(
      '-: kennisgever: gestopt na unhandledRejection: string',
    );
  });
});
