import { describe, expect, it } from 'vitest';
import {
  HERVERDEELREDENEN,
  teOverdragen,
  naarHuidigeConsulent,
  overdrachtAanZelfde,
  toetsReden,
} from './herverdelen.js';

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
      ]).map((m) => m.id),
    ).toEqual(['M-1', 'M-2']);
  });

  it('een afgeronde melding met een open taak gaat ook over, zodat de taak een eigenaar houdt (ADR-0038, optie 6A)', () => {
    expect(
      teOverdragen([
        { id: 'M-1', status: 'nieuw', openTaak: false },
        { id: 'M-3', status: 'afgerond', openTaak: false },
        { id: 'M-4', status: 'afgerond', openTaak: true },
      ]).map((m) => m.id),
    ).toEqual(['M-1', 'M-4']);
  });
});

describe('R-010 invoerfout: naar wie het werk al heeft (besluit eigenaar 2026-11-13)', () => {
  it('herverdelen naar de huidige consulent is een invoerfout', () => {
    expect(naarHuidigeConsulent('C-15', 'C-15')).toBe(true);
  });

  it('herverdelen naar een andere consulent, of van een melding zonder toewijzing, is geen invoerfout', () => {
    expect(naarHuidigeConsulent('C-15', 'C-20')).toBe(false);
    expect(naarHuidigeConsulent(null, 'C-20')).toBe(false);
  });

  it('spaties tellen niet mee', () => {
    expect(naarHuidigeConsulent('C-15', ' C-15 ')).toBe(true);
    expect(overdrachtAanZelfde(' C-15', 'C-15 ')).toBe(true);
  });

  it('overdragen met van gelijk aan naar is een invoerfout; aan een ander niet', () => {
    expect(overdrachtAanZelfde('C-15', 'C-15')).toBe(true);
    expect(overdrachtAanZelfde('C-15', 'C-20')).toBe(false);
  });
});
