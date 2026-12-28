import { describe, expect, it } from 'vitest';
import { BuitenFeestdagentabel, GEDEKTE_JAREN, geenWerkdagVolgensAtw } from '../../kalender/domain/feestdagen.js';
import { dagenTussen, kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';
import { bepaalPlangelegenheid } from './plangelegenheid.js';

const plangelegenheid = (meldingsdatum: string) => bepaalPlangelegenheid(kalenderdatum(meldingsdatum));

describe('R-001 wettelijke plangelegenheid', () => {
  it('zeven dagen na een melding op vrijdag is vrijdag: er schuift niets', () => {
    expect(plangelegenheid('2026-11-20')).toEqual({
      regel: 'R-001',
      meldingsdatum: '2026-11-20',
      zevenDagenNaMelding: '2026-11-27',
      totEnMet: '2026-11-27',
      verschuiving: null,
      bronnen: ['B-001'],
    });
  });

  it('een zevende dag op zaterdag schuift over de zondag naar maandag, met de reden en B-006', () => {
    expect(plangelegenheid('2026-11-21')).toEqual({
      regel: 'R-001',
      meldingsdatum: '2026-11-21',
      zevenDagenNaMelding: '2026-11-28',
      totEnMet: '2026-11-30',
      verschuiving: { van: '2026-11-28', reden: { soort: 'zaterdag' } },
      bronnen: ['B-001', 'B-006'],
    });
  });

  it('noemt de feestdag waarop de zevende dag valt', () => {
    expect(plangelegenheid('2027-03-19').verschuiving).toEqual({
      van: '2027-03-26',
      reden: { soort: 'feestdag', naam: 'Goede Vrijdag' },
    });
  });

  it('weigert een einde in een jaar dat de feestdagentabel niet volledig dekt', () => {
    expect(() => plangelegenheid('2028-12-30')).toThrow(BuitenFeestdagentabel);
  });

  // Atw art. 2: een termijn van ten minste drie dagen wordt zo nodig verlengd, zodat er minstens twee
  // dagen in liggen die geen zaterdag, zondag of feestdag zijn. Niet gebouwd [A]: met de tabel van de
  // gedekte jaren komt dat bij zeven dagen nooit voor. Deze test bewijst dat voor elke meldingsdatum.
  it('Atw art. 2 speelt nooit: elke plangelegenheid in de gedekte jaren bevat minstens twee werkdagen', () => {
    const tekort: string[] = [];
    // Tot en met 20 december van het laatste gedekte jaar: een later einde kan in het jaar erna vallen. Zo valt een
    // nieuw jaar in de tabel er vanzelf onder (R-001).
    const laatste = kalenderdatum(`${Math.max(...GEDEKTE_JAREN)}-12-20`);
    for (
      let melding = kalenderdatum(`${Math.min(...GEDEKTE_JAREN)}-01-01`);
      melding <= laatste;
      melding = plusDagen(melding, 1)
    ) {
      const { totEnMet } = bepaalPlangelegenheid(melding);
      const werkdagen = Array.from({ length: dagenTussen(melding, totEnMet) }, (_, i) =>
        plusDagen(melding, i + 1),
      ).filter((dag) => geenWerkdagVolgensAtw(dag) === null).length;
      if (werkdagen < 2) tekort.push(melding);
    }

    expect(tekort).toEqual([]);
  });
});
