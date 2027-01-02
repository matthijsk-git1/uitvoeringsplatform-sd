import { describe, expect, it } from 'vitest';
import {
  krijgtOverdrachtstaak,
  HERVERDEELREDENEN,
  teOverdragen,
  naarHuidigeConsulent,
  overdrachtAanZelfde,
  toetsReden,
  toetsRedenBijToewijzing,
  vorigeConsulent,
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
  it('een gesloten zaak gaat mee, en geeft alleen een taak als er nog iets open staat (R-092 van wmo-aanvraag)', () => {
    const dicht = { status: 'in behandeling', gesloten: true } as const;
    expect(teOverdragen([dicht])).toEqual([dicht]);
    expect(krijgtOverdrachtstaak(dicht)).toBe(false);
    expect(krijgtOverdrachtstaak({ ...dicht, openTaak: true })).toBe(true);
    expect(krijgtOverdrachtstaak({ gesloten: false })).toBe(true);
  });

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

describe('R-010: van wie de melding komt (AUD-067)', () => {
  const [fatima, daan, vertrokken] = [
    { consulent: 'C-15', naam: 'Fatima' },
    { consulent: 'C-20', naam: 'Daan' },
    { consulent: 'C-9', naam: null },
  ];

  it('de laatste in de geschiedenis die haar nu niet heeft', () => {
    expect(vorigeConsulent([fatima, daan], 'C-20')).toEqual({ naam: 'Fatima' });
    expect(vorigeConsulent([fatima, daan, fatima], 'C-15')).toEqual({ naam: 'Daan' });
    // Na een overdracht aan een ander team heeft nog niemand haar.
    expect(vorigeConsulent([fatima, daan], null)).toEqual({ naam: 'Daan' });
  });

  it('niemand had haar eerder: null; een onbekende naam is iets anders', () => {
    expect(vorigeConsulent([], 'C-15')).toBeNull();
    expect(vorigeConsulent([fatima], 'C-15')).toBeNull();
    expect(vorigeConsulent([vertrokken, fatima], 'C-15')).toEqual({ naam: null });
  });
});

describe('R-010: de reden bij wie de melding nu heeft (AUD-067)', () => {
  it('heeft niemand haar, dan hoort er geen reden of toelichting bij', () => {
    const geen = { geldig: true, reden: null, toelichting: null };
    expect(toetsRedenBijToewijzing(null, undefined, undefined)).toEqual(geen);
    expect(toetsRedenBijToewijzing(null, ' ', '')).toEqual(geen);
    const fout = { geldig: false, fout: 'reden hoort niet bij een eerste toewijzing' };
    expect(toetsRedenBijToewijzing(null, 'anders', undefined)).toEqual(fout);
    expect(toetsRedenBijToewijzing(null, undefined, 'omdat')).toEqual(fout);
  });

  it('van de ene consulent naar de andere is ze verplicht', () => {
    expect(toetsRedenBijToewijzing('C-15', undefined, undefined)).toEqual({ geldig: false, fout: 'reden ontbreekt' });
    expect(toetsRedenBijToewijzing('C-15', 'afwezig', '')).toEqual({
      geldig: true,
      reden: 'afwezig',
      toelichting: null,
    });
  });
});
