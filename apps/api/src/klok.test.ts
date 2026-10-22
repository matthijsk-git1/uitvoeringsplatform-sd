import { describe, expect, it } from 'vitest';
import { nuAlsTijdstip, vandaagInNederland } from './klok.js';

describe('nuAlsTijdstip', () => {
  it('geeft het tijdstip als ISO-tekst in UTC, met de tijdzone erbij', () => {
    expect(nuAlsTijdstip(new Date('2026-11-21T00:30:00+01:00'))).toBe('2026-11-20T23:30:00.000Z');
  });
});

describe('vandaagInNederland', () => {
  it('geeft de Nederlandse kalenderdatum, ook als het in UTC nog gisteren is', () => {
    expect(vandaagInNederland(new Date('2026-11-06T23:30:00Z'))).toBe('2026-11-07');
    expect(vandaagInNederland(new Date('2026-07-01T21:59:59Z'))).toBe('2026-07-01');
  });
});
