import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { LEGE_BESLUITINHOUD } from './besluit.js';
import { afwijkingVan, conceptUitVerzoek, productstandVan, type Verwijzing } from './verwijzing.js';

// R-113 en R-114: van wat de aanbieder vroeg naar het besluit (GC-352).
const GEVRAAGD: Verwijzing = {
  aanbieder: 'de-brug',
  naamAanbieder: 'De Brug (synthetisch)',
  gezagsdragerBekend: null,
  referentie: 'DB-77',
  categorie: '45',
  code: 'VJ45',
  ingangsdatum: kalenderdatum('2027-02-08'),
  einddatum: kalenderdatum('2027-08-07'),
  omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
  budget: null,
  verwijzer: { type: 'huisarts', naam: null, code: null },
  commentaar: 'Synthetische toelichting',
};
const PRODUCT = { categorie: '45', code: 'VJ45', eersteDag: null, laatsteDag: null };
const ZELFDE = conceptUitVerzoek(GEVRAAGD);

describe('R-114 het concept begint met wat er is gevraagd', () => {
  it('neemt aanbieder, periode en omvang over, en niets anders', () => {
    expect(ZELFDE).toEqual({
      ...LEGE_BESLUITINHOUD,
      aanbieder: 'de-brug',
      ingangsdatum: '2027-02-08',
      einddatum: '2027-08-07',
      omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
    });
  });

  it('wat de aanbieder niet noemde, blijft leeg', () => {
    const { einddatum, omvang } = conceptUitVerzoek({ ...GEVRAAGD, einddatum: null, omvang: null });
    expect({ einddatum, omvang }).toEqual({ einddatum: null, omvang: LEGE_BESLUITINHOUD.omvang });
  });
});

describe('R-114 het besluit noemt het verschil', () => {
  it('geen verschil, ook niet als de aanbieder iets niet noemde', () => {
    expect(afwijkingVan(GEVRAAGD, ZELFDE, PRODUCT)).toBeNull();
    const weinig = { ...GEVRAAGD, einddatum: null, omvang: null, code: null, categorie: null };
    expect(afwijkingVan(weinig, ZELFDE, PRODUCT)).toBeNull();
  });

  it('in één zin wat er is gevraagd', () => {
    expect(afwijkingVan(GEVRAAGD, { ...ZELFDE, omvang: { ...ZELFDE.omvang, volume: 1 } }, PRODUCT)).toBe(
      'De aanbieder vroeg om 2 uur per week.',
    );
    const korter = { ...ZELFDE, einddatum: kalenderdatum('2027-06-30'), omvang: { ...ZELFDE.omvang, volume: 1 } };
    expect(afwijkingVan(GEVRAAGD, korter, { categorie: '45', code: 'XX' })).toBe(
      'De aanbieder vroeg om een ander product, 2 uur per week en hulp vanaf 8 februari 2027 tot en met 7 augustus 2027.',
    );
  });
});

describe('R-113 wat de inrichting over het product zegt', () => {
  it.each([
    [undefined, 'levert deze hulp niet'],
    [PRODUCT, 'levert het gevraagde product'],
    [{ ...PRODUCT, code: 'XX' }, 'levert een ander product'],
    [{ ...PRODUCT, laatsteDag: kalenderdatum('2027-02-07') }, 'gestopt'],
    [{ ...PRODUCT, eersteDag: kalenderdatum('2027-02-09') }, 'nog niet ingegaan'],
  ] as const)('%o: %s', (ingericht, stand) => {
    expect(productstandVan(GEVRAAGD, ingericht)).toBe(stand);
  });
});
