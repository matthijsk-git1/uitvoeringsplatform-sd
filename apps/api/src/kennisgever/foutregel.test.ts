import { describe, expect, it } from 'vitest';
import { foutregel, stopregel } from './foutregel.js';

// Synthetisch adres; het mag nooit in de log komen (dreigingsmodel KG3).
const ADRES = 'test-inwoner@voorbeeld.example';

class SmtpFout extends Error {
  readonly code = 'EENVELOPE';
  constructor() {
    super(`Can't send mail - all recipients were rejected: 550 ${ADRES}`);
    this.name = 'SmtpFout';
  }
}

describe('de regel in de log bij een mislukte ronde (KG3)', () => {
  it('noemt de gemeente, de naam en de code, niet de melding', () => {
    const regel = foutregel('vlietdorp', new SmtpFout());

    expect(regel).toBe('vlietdorp: ronde mislukt: SmtpFout (EENVELOPE)');
    expect(regel).not.toContain('@');
    expect(regel).not.toContain('recipients');
  });

  it('een Error zonder code: alleen de naam', () => {
    expect(foutregel('heuvelstad', new TypeError(`ongeldig adres ${ADRES}`))).toBe(
      'heuvelstad: ronde mislukt: TypeError',
    );
  });

  it('een niet-Error: alleen de soort, ook als het een tekst met een adres is', () => {
    const regel = foutregel('vlietdorp', `mislukt voor ${ADRES}`);

    expect(regel).toBe('vlietdorp: ronde mislukt: string');
    expect(regel).not.toContain('@');
  });

  it('een object met code en message: de code, niet de message', () => {
    const regel = foutregel('vlietdorp', { code: 'ECONNRESET', message: `verbinding voor ${ADRES}` });

    expect(regel).toBe('vlietdorp: ronde mislukt: object (ECONNRESET)');
  });

  it('een naam of code die geen naam of code is, komt er niet in', () => {
    const fout = Object.assign(new Error('x'), { name: ADRES, code: `fout ${ADRES}` });

    const regel = foutregel('vlietdorp', fout);

    expect(regel).toBe('vlietdorp: ronde mislukt: Error');
  });
});

describe('de regel in de log als het proces stopt', () => {
  it('noemt de soort, de naam, de code en de plek, niet de melding', () => {
    const regel = stopregel('uncaughtException', new SmtpFout());

    expect(regel.split('\n')[0]).toBe('kennisgever: gestopt na uncaughtException: SmtpFout (EENVELOPE)');
    expect(regel).toMatch(/\n\s+at /);
    expect(regel).not.toContain(ADRES);
    expect(regel).not.toContain('recipients');
  });

  it('een melding over meer regels, ook een die op een plek lijkt, komt er niet in', () => {
    const fout = new Error(`eerste regel\n    at ${ADRES}`);

    expect(stopregel('uncaughtException', fout)).not.toContain(ADRES);
  });

  it('een niet-Error: alleen de soort', () => {
    expect(stopregel('unhandledRejection', `weg: ${ADRES}`)).toBe('kennisgever: gestopt na unhandledRejection: string');
  });
});
