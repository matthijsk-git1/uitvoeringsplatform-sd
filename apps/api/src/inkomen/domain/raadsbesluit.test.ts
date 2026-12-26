import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { centen } from './centen.js';
import {
  kostenOntstaanOp,
  nieuwBesluitTotEnMet,
  type Raadsbesluit,
  raadsbesluitfout,
  signalenBij,
} from './raadsbesluit.js';

// R-060 en R-064 Wat de consulent uit het besluit van de Raad overneemt (docs/context/inkomen/regels.md). Nora en alle nummers zijn verzonnen.
const VANDAAG = kalenderdatum('2027-02-22');
const NORA: Raadsbesluit = {
  datum: kalenderdatum('2027-02-01'),
  kenmerk: '4AB1234',
  soort: 'gewone toevoeging',
  verlaging: true,
  ontvangenDoorAdvocaat: null,
};
const signalen = (bedrag: number, anders: Partial<Raadsbesluit> = {}) =>
  signalenBij({ ...NORA, ...anders }, centen(bedrag));

describe('signalen bij de eigen bijdrage', () => {
  it('V-I1: € 196,00 met de verlaging klopt', () => {
    expect(signalen(19_600)).toEqual([]);
  });

  it('V-I2: ontbreekt de verlaging bij een gewone toevoeging, dan zegt het systeem dat', () => {
    expect(signalen(26_800, { verlaging: false })).toEqual(['verlaging ontbreekt']);
  });

  it('V-I5: bij eenvoudig rechtskundig advies geldt de verlaging niet, dus geen signaal', () => {
    for (const bedrag of [10_500, 17_700]) {
      expect(signalen(bedrag, { soort: 'eenvoudig rechtskundig advies', verlaging: false })).toEqual([]);
    }
  });

  it.each([26_800, 49_600, 70_800, 92_100, 113_100])('elk bedrag van 2027 min € 72,00 klopt: %d', (bedrag) => {
    expect(signalen(bedrag - 7_200)).toEqual([]);
  });

  it.each([
    ['een typefout', 16_900, {}],
    ['met verlaging, maar het bedrag is dat zonder', 26_800, {}],
    ['een bedrag van de andere soort', 10_500, { verlaging: false }],
    ['een verlaging die bij deze soort niet bestaat', 10_500, { soort: 'eenvoudig rechtskundig advies' }],
  ] as const)('een waarschuwing, geen weigering: %s', (_, bedrag, anders) => {
    expect(signalen(bedrag, anders)).toContain('bedrag niet bekend');
  });

  it('van een jaar zonder bekendgemaakte bedragen zegt het systeem dat het niets kan nakijken', () => {
    expect(signalen(16_900, { datum: kalenderdatum('2026-12-31') })).toEqual(['bedragen van dat jaar niet bekend']);
  });
});

describe('de dag waarop de kosten ontstaan (J4)', () => {
  it('is de dag waarop de advocaat het besluit ontving, en anders de datum van het besluit', () => {
    expect(kostenOntstaanOp(NORA)).toBe('2027-02-01');
    expect(kostenOntstaanOp({ ...NORA, ontvangenDoorAdvocaat: kalenderdatum('2027-02-03') })).toBe('2027-02-03');
  });
});

describe('wat niet kan', () => {
  it.each([
    ['het klopt', {}, null],
    ['een datum in de toekomst', { datum: kalenderdatum('2027-02-23') }, 'datum in de toekomst'],
    ['ontvangen in de toekomst', { ontvangenDoorAdvocaat: kalenderdatum('2027-02-23') }, 'datum in de toekomst'],
    [
      'ontvangen vóór het besluit',
      { ontvangenDoorAdvocaat: kalenderdatum('2027-01-31') },
      'ontvangen vóór het besluit',
    ],
    ['zonder kenmerk', { kenmerk: '' }, 'geen kenmerk'],
    ['een te lang kenmerk', { kenmerk: 'x'.repeat(41) }, 'kenmerk te lang'],
  ] as const)('%s', (_, anders, fout) => {
    expect(raadsbesluitfout({ ...NORA, ...anders }, VANDAAG)).toBe(fout);
  });
});

describe('een nieuw besluit van de Raad vragen (R-064; B-077 art. 34c)', () => {
  it('kan tot en met zes weken na de datum op het besluit', () => {
    expect(nieuwBesluitTotEnMet(NORA)).toBe('2027-03-15');
    expect(nieuwBesluitTotEnMet({ datum: kalenderdatum('2027-02-15') })).toBe('2027-03-30');
  });

  it('bij een besluit van buiten de feestdagentabel noemt het systeem geen dag', () => {
    expect(nieuwBesluitTotEnMet({ datum: kalenderdatum('2025-06-02') })).toBeNull();
  });
});
