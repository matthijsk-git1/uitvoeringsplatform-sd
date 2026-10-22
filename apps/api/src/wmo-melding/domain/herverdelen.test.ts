import { describe, expect, it } from 'vitest';
import { HERVERDEELREDENEN, teOverdragen, toetsReden } from './herverdelen.js';

describe('R-010 reden bij herverdelen en overdragen (C-R05)', () => {
  it('kent een vaste lijst', () => {
    expect(HERVERDEELREDENEN).toEqual(['afwezig', 'uit dienst', 'te hoge belasting', 'anders']);
  });

  it.each(['afwezig', 'uit dienst', 'te hoge belasting'])('%s is geldig, ook zonder toelichting', (reden) => {
    expect(toetsReden(reden, undefined)).toEqual({ geldig: true, reden, toelichting: null });
  });

  it('anders vraagt een toelichting', () => {
    expect(toetsReden('anders', 'Synthetisch: herschikking na een reorganisatie')).toEqual({
      geldig: true,
      reden: 'anders',
      toelichting: 'Synthetisch: herschikking na een reorganisatie',
    });
    expect(toetsReden('anders', undefined)).toEqual({ geldig: false, fout: 'toelichting ontbreekt' });
    expect(toetsReden('anders', '   ')).toEqual({ geldig: false, fout: 'toelichting ontbreekt' });
  });

  it('zonder reden, of met een reden buiten de lijst: ongeldig', () => {
    expect(toetsReden(undefined, undefined)).toEqual({ geldig: false, fout: 'reden ontbreekt' });
    expect(toetsReden('', undefined)).toEqual({ geldig: false, fout: 'reden ontbreekt' });
    expect(toetsReden('vakantie', undefined)).toEqual({ geldig: false, fout: 'onbekende reden' });
  });

  it('een toelichting langer dan 500 tekens is ongeldig', () => {
    expect(toetsReden('anders', 'x'.repeat(501))).toEqual({ geldig: false, fout: 'toelichting te lang' });
    expect(toetsReden('anders', 'x'.repeat(500)).geldig).toBe(true);
  });
});

describe('R-010 overdragen bij afwezigheid (C-R06)', () => {
  it('alles wat niet afgerond is, gaat over', () => {
    expect(
      teOverdragen([
        { id: 'M-1', status: 'nieuw' },
        { id: 'M-2', status: 'in behandeling' },
        { id: 'M-3', status: 'afgerond' },
      ]),
    ).toEqual(['M-1', 'M-2']);
  });
});
