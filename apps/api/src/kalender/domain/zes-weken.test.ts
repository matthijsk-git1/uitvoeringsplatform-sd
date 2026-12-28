import { describe, expect, it } from 'vitest';
import { kalenderdatum } from './kalenderdatum.js';
import { zesWekenVanaf } from './zes-weken.js';

describe('een termijn van zes weken (R-001, R-030, R-043; B-006)', () => {
  it('eindigt 42 dagen na dag 0', () => {
    expect(zesWekenVanaf(kalenderdatum('2026-10-20'))).toEqual({
      zesWekenErna: '2026-12-01',
      laatsteDag: '2026-12-01',
      verschuiving: null,
    });
  });

  it('schuift van een vrije dag naar de eerstvolgende werkdag, en zegt waarom', () => {
    // 14 november 2026 plus 42 dagen is tweede kerstdag, een zaterdag; de maandag erna is een werkdag.
    const termijn = zesWekenVanaf(kalenderdatum('2026-11-14'));
    expect(termijn.zesWekenErna).toBe('2026-12-26');
    expect(termijn.laatsteDag).toBe('2026-12-28');
    expect(termijn.verschuiving?.van).toBe('2026-12-26');
  });

  it('gokt niet buiten de feestdagentabel (ADR-0015)', () => {
    expect(() => zesWekenVanaf(kalenderdatum('2099-12-01'))).toThrow();
  });
});
