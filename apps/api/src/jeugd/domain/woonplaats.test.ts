import { describe, expect, it } from 'vitest';
import type { Afwijzingsgrond } from '../../afwijzen/domain/gronden.js';
import { toetsWoonplaats, WOONPLAATS_GRONDEN, WOONPLAATS_UITKOMSTEN, woonplaatsHoudtTegen } from './woonplaats.js';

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

  it('een afwijzing kan ook voor een kind uit een andere gemeente, als de gronden dat zeggen (R-093)', () => {
    const op = (afwijzing: { readonly gronden: readonly Afwijzingsgrond[] }) =>
      ({ uitkomst: 'afwijzing', afwijzing }) as const;
    const andereGemeente = { gronden: ['andere gemeente'] } as const;
    const andereWet = { gronden: ['andere wet'] } as const;
    expect(woonplaatsHoudtTegen(undefined, op(andereGemeente))).toBe('woonplaats niet vastgelegd');
    expect(woonplaatsHoudtTegen('in een andere gemeente', op(andereGemeente))).toBeNull();
    expect(woonplaatsHoudtTegen('in een andere gemeente', op(andereWet))).toBe('grond past niet bij de woonplaats');
    expect(woonplaatsHoudtTegen('in deze gemeente', op(andereGemeente))).toBe('grond past niet bij de woonplaats');
    expect(woonplaatsHoudtTegen('in deze gemeente', op(andereWet))).toBeNull();
  });

  it('niet behandelen (R-094) kan ook zonder woonplaats', () => {
    expect(woonplaatsHoudtTegen(undefined, { uitkomst: 'niet behandelen', afwijzing: null })).toBeNull();
  });
});
