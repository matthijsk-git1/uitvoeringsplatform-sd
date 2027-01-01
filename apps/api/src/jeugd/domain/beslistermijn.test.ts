import { describe, expect, it } from 'vitest';
import { BuitenFeestdagentabel } from '../../kalender/domain/feestdagen.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bepaalBeslistermijn } from './beslistermijn.js';

// R-038 (docs/context/jeugd/regels.md), concept-cases V-J1 en V-J2.
describe('bepaalBeslistermijn (R-038)', () => {
  it('V-J1: ontvangen op maandag 8 februari 2027, uiterlijk op maandag 5 april 2027', () => {
    expect(bepaalBeslistermijn(kalenderdatum('2027-02-08'))).toEqual({
      regel: 'R-038',
      datumVanOntvangst: '2027-02-08',
      achtWekenNaOntvangst: '2027-04-05',
      einddatum: '2027-04-05',
      verschuiving: null,
      uitleg:
        'De gemeente beslist uiterlijk op 5 april 2027: acht weken na de aanvraag van 8 februari 2027 ' +
        '(Algemene wet bestuursrecht, art. 4:13).',
      bronnen: ['B-007'],
    });
  });

  it('V-J2: acht weken later is Tweede Paasdag, dus een dag later', () => {
    const termijn = bepaalBeslistermijn(kalenderdatum('2027-02-01'));

    expect(termijn.achtWekenNaOntvangst).toBe('2027-03-29');
    expect(termijn.einddatum).toBe('2027-03-30');
    expect(termijn.verschuiving).toMatchObject({ van: '2027-03-29', reden: { soort: 'feestdag' } });
    expect(termijn.uitleg).toBe(
      'De gemeente beslist uiterlijk op 30 maart 2027: acht weken na de aanvraag van 1 februari 2027 valt op een ' +
        'feestdag, daarom schuift het einde naar de eerstvolgende werkdag ' +
        '(Algemene wet bestuursrecht, art. 4:13; Algemene termijnenwet, art. 1).',
    );
    expect(termijn.bronnen).toEqual(['B-007', 'B-006']);
  });

  it('R-094: uitstel met instemming telt erbij, en pas daarna schuift het einde', () => {
    const uitstel = (eersteDag: string, laatsteDag: string) => ({
      eersteDag: kalenderdatum(eersteDag),
      laatsteDag: kalenderdatum(laatsteDag),
    });
    // Twee perioden die elkaar een dag raken: samen dertien dagen, dus tot en met zondag 18 april.
    const termijn = bepaalBeslistermijn(kalenderdatum('2027-02-08'), [
      uitstel('2027-03-01', '2027-03-07'),
      uitstel('2027-03-07', '2027-03-13'),
    ]);
    expect(termijn).toMatchObject({ achtWekenNaOntvangst: '2027-04-05', einddatum: '2027-04-19' });
    expect(termijn.verschuiving).toMatchObject({ van: '2027-04-18' });
    expect(termijn.uitleg).toBe(
      'De gemeente beslist uiterlijk op 19 april 2027: acht weken en 13 dagen na de aanvraag van 8 februari 2027 valt op een ' +
        'zondag, daarom schuift het einde naar de eerstvolgende werkdag. De 13 dagen tellen erbij, omdat er schriftelijk is ' +
        'ingestemd met uitstel (Algemene wet bestuursrecht, art. 4:13 en 4:15; Algemene termijnenwet, art. 1).',
    );
    expect(bepaalBeslistermijn(kalenderdatum('2027-02-08'), [uitstel('2027-03-01', '2027-03-01')]).uitleg).toBe(
      'De gemeente beslist uiterlijk op 6 april 2027: acht weken en 1 dag na de aanvraag van 8 februari 2027. De 1 dag telt ' +
        'erbij, omdat er schriftelijk is ingestemd met uitstel (Algemene wet bestuursrecht, art. 4:13 en 4:15).',
    );
  });

  it('buiten de feestdagentabel een fout, geen gok (ADR-0015)', () => {
    expect(() => bepaalBeslistermijn(kalenderdatum('2028-12-01'))).toThrow(BuitenFeestdagentabel);
  });
});
