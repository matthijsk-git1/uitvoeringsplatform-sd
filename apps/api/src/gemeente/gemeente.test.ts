import { describe, expect, it } from 'vitest';
import { parseGemeente } from './gemeente.js';

describe('parseGemeente', () => {
  it('accepteert een toegestane gemeente', () => {
    expect(parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad'])).toBe('vlietdorp');
  });

  it('weigert een onbekende gemeente', () => {
    expect(() => parseGemeente('elders', ['vlietdorp', 'heuvelstad'])).toThrow(/Onbekende gemeente/);
  });
});
