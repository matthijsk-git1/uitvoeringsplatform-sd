import { describe, expect, it } from 'vitest';
import { meldingsdatumUit } from './meldingsdatum.js';

// B4: de meldingsdatum is de kalenderdatum in Nederlandse tijd waarop de melding binnenkomt.
describe('meldingsdatumUit', () => {
  it('neemt de Nederlandse kalenderdatum, ook laat op de avond (wintertijd)', () => {
    expect(meldingsdatumUit('2026-11-06T23:45:00+01:00')).toBe('2026-11-06');
  });

  it('rekent een UTC-tijdstip om naar Nederlandse tijd (wintertijd, +1 uur)', () => {
    expect(meldingsdatumUit('2026-11-06T23:30:00Z')).toBe('2026-11-07');
  });

  it('rekent een UTC-tijdstip om naar Nederlandse tijd (zomertijd, +2 uur)', () => {
    expect(meldingsdatumUit('2026-07-01T22:30:00Z')).toBe('2026-07-02');
    expect(meldingsdatumUit('2026-07-01T21:59:59Z')).toBe('2026-07-01');
  });

  it('weigert een tijdstip zonder tijdzone', () => {
    expect(() => meldingsdatumUit('2026-11-06T23:45:00')).toThrow(/tijdzone/);
  });

  it('weigert een ongeldig tijdstip', () => {
    expect(() => meldingsdatumUit('gisteren')).toThrow(/Ongeldig tijdstip/);
  });
});
