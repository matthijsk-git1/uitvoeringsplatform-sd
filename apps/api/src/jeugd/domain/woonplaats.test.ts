import { describe, expect, it } from 'vitest';
import {
  toetsWoonplaats,
  WOONPLAATS_GRONDEN,
  WOONPLAATS_UITKOMSTEN,
  woonplaatsHoudtTegen,
} from './woonplaats.js';

describe('R-047 de woonplaats van het kind', () => {
  it('elke uitkomst kan met elke grond', () => {
    for (const uitkomst of WOONPLAATS_UITKOMSTEN) {
      for (const grond of WOONPLAATS_GRONDEN) {
        expect(toetsWoonplaats({ uitkomst, grond })).toEqual({ geldig: true, woonplaats: { uitkomst, grond } });
      }
    }
  });

  it.each([
    ['', 'woonadres', 'uitkomst ontbreekt'],
    ['weet ik niet', 'woonadres', 'onbekende uitkomst'],
    ['in deze gemeente', '', 'grond ontbreekt'],
    ['in deze gemeente', 'gevoel', 'onbekende grond'],
  ])('uitkomst "%s" met grond "%s": %s', (uitkomst, grond, fout) => {
    expect(toetsWoonplaats({ uitkomst, grond })).toEqual({ geldig: false, fout });
  });

  it('alleen "in deze gemeente" laat een besluit toe', () => {
    expect(woonplaatsHoudtTegen(undefined)).toBe('woonplaats niet vastgelegd');
    expect(woonplaatsHoudtTegen('in een andere gemeente')).toBe('woonplaats in een andere gemeente');
    expect(woonplaatsHoudtTegen('in deze gemeente')).toBeNull();
  });
});
