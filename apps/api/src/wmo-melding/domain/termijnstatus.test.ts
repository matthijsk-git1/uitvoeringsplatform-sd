import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bepaalOnderzoekstermijn } from './onderzoekstermijn.js';
import { bepaalTermijnstatus } from './termijnstatus.js';

const status = (meldingsdatum: string, peildatum: string) =>
  bepaalTermijnstatus(bepaalOnderzoekstermijn(kalenderdatum(meldingsdatum)).einddatum, kalenderdatum(peildatum), 14);

// M-14 (7 oktober 2026) eindigt op woensdag 18 november 2026.
describe('R-002 termijnstatus', () => {
  it('GC-004: 15 dagen resterend is ruim', () => {
    expect(status('2026-10-07', '2026-11-03')).toEqual({ regel: 'R-002', status: 'ruim', resterendeDagen: 15 });
  });

  it('GC-005: 14 dagen resterend is let op', () => {
    expect(status('2026-10-07', '2026-11-04')).toEqual({ regel: 'R-002', status: 'let op', resterendeDagen: 14 });
  });

  it('GC-006: 1 dag resterend is let op', () => {
    expect(status('2026-10-07', '2026-11-17')).toEqual({ regel: 'R-002', status: 'let op', resterendeDagen: 1 });
  });

  it('GC-007: op de einddatum is vandaag', () => {
    expect(status('2026-10-07', '2026-11-18')).toEqual({ regel: 'R-002', status: 'vandaag', resterendeDagen: 0 });
  });

  it('GC-008: een dag na de einddatum is verstreken', () => {
    expect(status('2026-10-07', '2026-11-19')).toEqual({ regel: 'R-002', status: 'verstreken', resterendeDagen: -1 });
  });

  it('GC-010: rekent met de verschoven einddatum (maandag 21 december 2026), niet met zaterdag 19 december', () => {
    expect(status('2026-11-07', '2026-12-21')).toEqual({ regel: 'R-002', status: 'vandaag', resterendeDagen: 0 });
  });

  it('specificatie op peildatum 16 november 2026: M-3 let op, M-1 ruim', () => {
    expect(status('2026-10-12', '2026-11-16').status).toBe('let op');
    expect(status('2026-11-02', '2026-11-16').status).toBe('ruim');
  });

  describe('besluit 9: onderzoek uitgevoerd (R-013; concept V-TS1)', () => {
    // GC-063: M-1 van 2026-09-28, einde 2026-11-09, verstrekt op 2026-11-09.
    const einde = kalenderdatum('2026-11-09');
    const verstrekt = kalenderdatum('2026-11-09');

    it('na het verstrekken: onderzoek uitgevoerd, zonder resterende dagen, ook na het einde', () => {
      expect(bepaalTermijnstatus(einde, kalenderdatum('2026-11-16'), 14, verstrekt)).toEqual({
        regel: 'R-002',
        status: 'onderzoek uitgevoerd',
        resterendeDagen: null,
      });
    });

    it('op de dag van het verstrekken telt het al', () => {
      expect(bepaalTermijnstatus(einde, kalenderdatum('2026-11-09'), 14, verstrekt).status).toBe(
        'onderzoek uitgevoerd',
      );
    });

    it('vóór de dag van het verstrekken (peildatum in het verleden): de gewone status', () => {
      expect(bepaalTermijnstatus(einde, kalenderdatum('2026-11-06'), 14, verstrekt)).toEqual({
        regel: 'R-002',
        status: 'let op',
        resterendeDagen: 3,
      });
    });

    it('nog niet verstrekt: de gewone status', () => {
      expect(bepaalTermijnstatus(einde, kalenderdatum('2026-11-16'), 14, null).status).toBe('verstreken');
    });
  });
});
