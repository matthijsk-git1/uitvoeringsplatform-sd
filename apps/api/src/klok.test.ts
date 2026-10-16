import { describe, expect, it } from 'vitest';
import { vandaagInNederland } from './klok.js';

describe('vandaagInNederland', () => {
  it('geeft de Nederlandse kalenderdatum, ook als het in UTC nog gisteren is', () => {
    expect(vandaagInNederland(new Date('2026-11-06T23:30:00Z'))).toBe('2026-11-07');
    expect(vandaagInNederland(new Date('2026-07-01T21:59:59Z'))).toBe('2026-07-01');
  });
});
