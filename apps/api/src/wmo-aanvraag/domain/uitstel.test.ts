import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bepaalBeslistermijn } from './beslistermijn.js';
import { dagenUitstel, toetsUitstel, type Uitstelinvoer } from '../../afwijzen/domain/uitstel.js';

// R-089 Uitstel met instemming en R-026 De beslistermijn (docs/context/wmo-aanvraag/regels.md). De gegevens van GC-309; die case staat bij de use
// case (`application/reactie-en-uitstel.test.ts`).
const AANVRAAG = kalenderdatum('2027-03-01');
const FEITEN = {
  aanvraagdatum: AANVRAAG,
  vandaag: kalenderdatum('2027-03-09'),
  einddatum: bepaalBeslistermijn(AANVRAAG).einddatum,
};
const GOED = { ingestemdOp: '2027-03-09', weg: 'e-mail', eersteDag: '2027-03-10', laatsteDag: '2027-03-23' };
const toets = (anders: Uitstelinvoer = {}) => toetsUitstel({ ...GOED, ...anders }, FEITEN);
const periode = (eersteDag: string, laatsteDag: string) => ({
  eersteDag: kalenderdatum(eersteDag),
  laatsteDag: kalenderdatum(laatsteDag),
});

describe('R-089 de vorm van het uitstel', () => {
  it('goed: precies wat er is ingevuld', () => {
    expect(toets()).toEqual({ geldig: true, uitstel: GOED });
  });

  it.each([
    [{ weg: 'telefoon' }, 'onbekende manier van instemmen'],
    [{ ingestemdOp: '2027-02-30' }, 'dag van instemmen is geen datum'],
    [{ ingestemdOp: undefined }, 'dag van instemmen is geen datum'],
    [{ ingestemdOp: '2027-03-10' }, 'dag van instemmen in de toekomst'],
    [{ ingestemdOp: '2027-02-28' }, 'dag van instemmen voor de aanvraag'],
    [{ eersteDag: '' }, 'eerste dag is geen datum'],
    [{ laatsteDag: 'straks' }, 'laatste dag is geen datum'],
    [{ eersteDag: '2027-03-08' }, 'eerste dag voor de dag van instemmen'],
    [{ eersteDag: '2027-03-16' }, 'eerste dag na het einde van de termijn'],
    [{ laatsteDag: '2027-03-09' }, 'laatste dag voor de eerste dag'],
    [{ laatsteDag: '2028-03-10' }, 'laatste dag te ver weg'],
  ])('%j: %s', (anders, fout) => {
    expect(toets(anders)).toEqual({ geldig: false, fout });
  });

  it('de randen mogen: de dag van instemmen, de laatste dag van de termijn, één dag, en precies een jaar', () => {
    expect(toets({ eersteDag: '2027-03-09' }).geldig).toBe(true);
    expect(toets({ eersteDag: '2027-03-15' }).geldig).toBe(true);
    expect(toets({ laatsteDag: '2027-03-10' }).geldig).toBe(true);
    expect(toets({ laatsteDag: '2028-03-09' }).geldig).toBe(true);
  });
});

describe('R-026 de dagen uitstel in de beslistermijn', () => {
  it('beide dagen tellen mee; een dag in twee perioden telt één keer, in welke volgorde ook', () => {
    expect(dagenUitstel([])).toBe(0);
    expect(dagenUitstel([periode('2027-03-10', '2027-03-10')])).toBe(1);
    expect(dagenUitstel([periode('2027-03-10', '2027-03-23')])).toBe(14);
    const overlap = [periode('2027-03-20', '2027-03-25'), periode('2027-03-10', '2027-03-23')];
    expect(dagenUitstel(overlap)).toBe(16);
    expect(dagenUitstel([...overlap].reverse())).toBe(16);
    expect(dagenUitstel([...overlap, periode('2027-03-12', '2027-03-13')])).toBe(16);
    expect(dagenUitstel([periode('2027-03-10', '2027-03-11'), periode('2027-03-15', '2027-03-15')])).toBe(3);
  });

  it('de dagen komen bij de veertien, en pas daarna schuift het einde', () => {
    const termijn = bepaalBeslistermijn(AANVRAAG, [periode('2027-03-10', '2027-03-23')]);
    expect(termijn).toMatchObject({
      tweeWekenNaAanvraag: '2027-03-15',
      dagenStilstand: 14,
      einddatum: '2027-03-30',
      verschuiving: { van: '2027-03-29', reden: { soort: 'feestdag', naam: 'Tweede Paasdag' } },
      bronnen: ['B-001', 'B-007', 'B-006'],
    });
    expect(termijn.uitleg).toBe(
      'De gemeente beslist uiterlijk op 30 maart 2027: twee weken en 14 dagen na de aanvraag van 1 maart 2027 valt op een feestdag, daarom schuift ' +
        'het einde naar de eerstvolgende werkdag. De 14 dagen tellen erbij, omdat er schriftelijk is ingestemd met uitstel (Wmo 2015, art. 2.3.5 ' +
        'lid 2; Algemene wet bestuursrecht, art. 4:15; Algemene termijnenwet, art. 1).',
    );
  });

  it('één dag zonder verschuiving', () => {
    const termijn = bepaalBeslistermijn(AANVRAAG, [periode('2027-03-10', '2027-03-10')]);
    expect(termijn).toMatchObject({ dagenStilstand: 1, einddatum: '2027-03-16', verschuiving: null });
    expect(termijn.uitleg).toBe(
      'De gemeente beslist uiterlijk op 16 maart 2027: twee weken en 1 dag na de aanvraag van 1 maart 2027. De 1 dag telt erbij, omdat er ' +
        'schriftelijk is ingestemd met uitstel (Wmo 2015, art. 2.3.5 lid 2; Algemene wet bestuursrecht, art. 4:15).',
    );
    expect(bepaalBeslistermijn(AANVRAAG)).not.toHaveProperty('dagenStilstand');
  });
});
