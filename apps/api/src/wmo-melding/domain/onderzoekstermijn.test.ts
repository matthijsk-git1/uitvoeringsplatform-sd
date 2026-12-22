import { describe, expect, it } from 'vitest';
import { BuitenFeestdagentabel } from '../../kalender/domain/feestdagen.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { meldingsdatumUit } from './meldingsdatum.js';
import { bepaalOnderzoekstermijn } from './onderzoekstermijn.js';

const termijn = (meldingsdatum: string) => bepaalOnderzoekstermijn(kalenderdatum(meldingsdatum));

describe('R-001 onderzoekstermijn', () => {
  it('GC-001: melding op maandag 2 november 2026 eindigt op maandag 14 december 2026', () => {
    expect(termijn('2026-11-02')).toEqual({
      regel: 'R-001',
      meldingsdatum: '2026-11-02',
      zesWekenNaMelding: '2026-12-14',
      einddatum: '2026-12-14',
      verschuiving: null,
      uitleg:
        'Het onderzoek moet uiterlijk op 14 december 2026 klaar zijn: zes weken na de melding van 2 november 2026 (Wmo 2015, art. 2.3.2).',
      bronnen: ['B-001'],
    });
  });

  it('GC-002: einde op zaterdag 19 december 2026 schuift naar maandag 21 december 2026', () => {
    const uitkomst = termijn('2026-11-07');

    expect(uitkomst.zesWekenNaMelding).toBe('2026-12-19');
    expect(uitkomst.einddatum).toBe('2026-12-21');
    expect(uitkomst.verschuiving).toEqual({ van: '2026-12-19', reden: { soort: 'zaterdag' } });
    expect(uitkomst.uitleg).toBe(
      'Het onderzoek moet uiterlijk op 21 december 2026 klaar zijn: zes weken na de melding van 7 november 2026 valt op een zaterdag, daarom schuift het einde naar de eerstvolgende werkdag (Wmo 2015, art. 2.3.2; Algemene termijnenwet, art. 1).',
    );
    expect(uitkomst.bronnen).toEqual(['B-001', 'B-006']);
  });

  it('GC-003: einde op Eerste Kerstdag schuift over Tweede Kerstdag en zondag naar maandag 28 december 2026', () => {
    const uitkomst = termijn('2026-11-13');

    expect(uitkomst.zesWekenNaMelding).toBe('2026-12-25');
    expect(uitkomst.einddatum).toBe('2026-12-28');
    expect(uitkomst.verschuiving).toEqual({ van: '2026-12-25', reden: { soort: 'feestdag', naam: 'Eerste Kerstdag' } });
    expect(uitkomst.uitleg).toContain('valt op een feestdag, daarom schuift het einde naar de eerstvolgende werkdag');
  });

  it('GC-011: de termijn loopt vanaf ontvangst (vrijdag 23:45), niet vanaf registratie (maandag)', () => {
    const meldingsdatum = meldingsdatumUit('2026-11-06T23:45:00+01:00');
    const uitkomst = bepaalOnderzoekstermijn(meldingsdatum);

    expect(meldingsdatum).toBe('2026-11-06');
    expect(uitkomst.einddatum).toBe('2026-12-18');
    expect(uitkomst.verschuiving).toBeNull();
  });

  it('specificatie: M-1 (2 november 2026) en M-3 (12 oktober 2026)', () => {
    expect(termijn('2026-11-02').einddatum).toBe('2026-12-14');
    expect(termijn('2026-10-12').einddatum).toBe('2026-11-23');
  });

  it('weigert een einde in een jaar dat de feestdagentabel niet volledig dekt', () => {
    expect(() => termijn('2028-11-25')).toThrow(BuitenFeestdagentabel);
  });

  describe('2028 (optie B, Matthijs 2026-12-06)', () => {
    it('een melding op 2027-11-20: dag 42 is Nieuwjaarsdag 2028 (zaterdag), het einde maandag 2028-01-03', () => {
      expect(termijn('2027-11-20').einddatum).toBe('2028-01-03');
    });

    it('V-FD1: melding op 2028-03-03, dag 42 is Goede Vrijdag; na tweede Paasdag: dinsdag 2028-04-18', () => {
      const uitkomst = termijn('2028-03-03');
      expect(uitkomst.einddatum).toBe('2028-04-18');
      expect(uitkomst.uitleg).toContain('zes weken na de melding van 3 maart 2028 valt op een feestdag');
      expect(uitkomst.verschuiving).toEqual({
        van: '2028-04-14',
        reden: { soort: 'feestdag', naam: 'Goede Vrijdag' },
      });
    });

    it('V-FD2: melding op 2028-04-13, dag 42 is Hemelvaartsdag; na de gelijkgestelde vrijdag: maandag 2028-05-29', () => {
      expect(termijn('2028-04-13').einddatum).toBe('2028-05-29');
    });

    it('melding op 2028-04-24, dag 42 is tweede Pinksterdag: dinsdag 2028-06-06', () => {
      expect(termijn('2028-04-24').einddatum).toBe('2028-06-06');
    });
  });
});
