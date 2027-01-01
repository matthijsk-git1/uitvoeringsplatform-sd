import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  AFWIJZINGSGRONDEN,
  type Afwijzingsinvoer,
  GEVRAAGD_MAX,
  GEVRAAGD_OP_MAX,
  ontbrekendBijAfwijzing,
} from '../../afwijzen/domain/gronden.js';
import {
  type Afwijzing,
  artikelBij,
  grondenInHetBesluit,
  isOpvangOfBeschermdWonen,
  mogelijkeGronden,
  toetsAfwijzing,
  voorschriftBijAfwijzing,
  zelfdeAfwijzing,
} from './afwijzing.js';

// R-088 Een aanvraag afwijzen (docs/context/wmo-aanvraag/regels.md; ADR-0055). Synthetische gegevens; de cases GC-305 t/m GC-307 staan bij de
// use cases (`application/afwijzen.test.ts`).
const FEITEN = { meldingsdatum: kalenderdatum('2027-01-11'), vandaag: kalenderdatum('2027-02-17'), opvang: false };
const toets = (invoer: Afwijzingsinvoer, anders: Partial<typeof FEITEN> = {}) =>
  toetsAfwijzing(invoer, { ...FEITEN, ...anders });
const afwijzingUit = (invoer: Afwijzingsinvoer, anders: Partial<typeof FEITEN> = {}): Afwijzing => {
  const uitkomst = toets(invoer, anders);
  if (!uitkomst.geldig) throw new Error(uitkomst.fout);
  return uitkomst.afwijzing;
};

describe('R-088 opvang en beschermd wonen', () => {
  it.each([
    ['01', false],
    ['14', false],
    ['15', true],
    ['16', true],
    ['17', true],
    ['18', true],
    ['19', false],
    [null, false],
  ] as const)('productcategorie %s: %s', (categorie, opvang) => {
    expect(isOpvangOfBeschermdWonen(categorie)).toBe(opvang);
  });

  it('daar kan `andere gemeente` niet, en geldt voor eigen mogelijkheden een ander lid', () => {
    expect(mogelijkeGronden(false)).toEqual(AFWIJZINGSGRONDEN);
    expect(mogelijkeGronden(true)).toEqual(['eigen mogelijkheden', 'andere wet', 'werkt niet mee']);
    expect(toets({ gronden: ['andere gemeente'] }, { opvang: true })).toEqual({
      geldig: false,
      fout: 'grond kan niet bij opvang of beschermd wonen',
    });
    expect([artikelBij('eigen mogelijkheden', false), artikelBij('eigen mogelijkheden', true)]).toEqual([
      'art. 2.3.5 lid 3',
      'art. 2.3.5 lid 4',
    ]);
  });
});

describe('R-088 de vorm van een afwijzing', () => {
  it('leeg mag als concept; om aan te bieden ontbreken de grond, de motivering en het antwoord', () => {
    const leeg = afwijzingUit({});
    expect(leeg).toEqual({
      gronden: [],
      gevraagd: null,
      gevraagdOp: [],
      steuntOpAfwijkendeGegevens: null,
      opvang: false,
    });
    expect(ontbrekendBijAfwijzing(null, leeg)).toEqual(['gronden', 'motivering', 'steuntOpAfwijkendeGegevens']);
    const vol = afwijzingUit({ gronden: ['andere wet'], steuntOpAfwijkendeGegevens: true });
    expect(ontbrekendBijAfwijzing('M', vol)).toEqual([]);
  });

  it('bij `werkt niet mee` ook wat er gevraagd is en wanneer; zonder die grond telt dat niet', () => {
    const zonder = afwijzingUit({ gronden: ['werkt niet mee'], gevraagd: '  ', steuntOpAfwijkendeGegevens: false });
    expect(ontbrekendBijAfwijzing('M', zonder)).toEqual(['gevraagd', 'gevraagdOp']);
    const met = { gevraagd: ' Een afspraak. ', gevraagdOp: ['2027-02-12', '2027-02-09', '', '2027-02-12'] };
    expect(afwijzingUit({ gronden: ['werkt niet mee'], ...met })).toMatchObject({
      gevraagd: 'Een afspraak.',
      gevraagdOp: ['2027-02-09', '2027-02-12'],
    });
    expect(afwijzingUit({ gronden: ['andere wet'], ...met })).toMatchObject({ gevraagd: null, gevraagdOp: [] });
  });

  it.each([
    [{ gronden: ['te duur'] }, 'grond staat niet in de lijst'],
    [{ gronden: ['andere wet', 'andere wet'] }, 'grond dubbel'],
    [{ gronden: ['werkt niet mee'], gevraagd: 'x'.repeat(GEVRAAGD_MAX + 1) }, 'wat er gevraagd is te lang'],
    [
      { gronden: ['werkt niet mee'], gevraagdOp: Array<string>(GEVRAAGD_OP_MAX + 1).fill('2027-02-09') },
      'te veel dagen',
    ],
    [{ gronden: ['werkt niet mee'], gevraagdOp: ['2027-02-30'] }, 'dag van vragen is geen datum'],
    [{ gronden: ['werkt niet mee'], gevraagdOp: ['2027-01-10'] }, 'dag van vragen voor de melding'],
    [{ gronden: ['werkt niet mee'], gevraagdOp: ['2027-02-18'] }, 'dag van vragen in de toekomst'],
  ])('%j: %s', (invoer, fout) => {
    expect(toets(invoer)).toEqual({ geldig: false, fout });
  });

  it('de dag van de melding en vandaag mogen allebei', () => {
    const invoer = { gronden: ['werkt niet mee'], gevraagdOp: ['2027-01-11', '2027-02-17'] };
    expect(toets(invoer).geldig).toBe(true);
  });

  it('een andere volgorde van aanklikken is dezelfde afwijzing; een ander antwoord niet', () => {
    const a = afwijzingUit({ gronden: ['andere wet', 'eigen mogelijkheden'] });
    expect(zelfdeAfwijzing(a, afwijzingUit({ gronden: ['eigen mogelijkheden', 'andere wet'] }))).toBe(true);
    expect(zelfdeAfwijzing(a, { ...a, steuntOpAfwijkendeGegevens: true })).toBe(false);
    expect(zelfdeAfwijzing(a, { ...a, opvang: true })).toBe(false);
    expect([zelfdeAfwijzing(a, null), zelfdeAfwijzing(null, null)]).toEqual([false, true]);
  });
});

describe('R-088 de gronden in het besluit', () => {
  it('per grond het artikel en een zin; bij `werkt niet mee` met de dagen', () => {
    const afwijzing = afwijzingUit({
      gronden: [...AFWIJZINGSGRONDEN],
      gevraagd: 'Een afspraak.',
      gevraagdOp: ['2027-02-09', '2027-02-12', '2027-02-15'],
    });
    const gronden = grondenInHetBesluit(afwijzing);
    expect(gronden.map((g) => g.artikel)).toEqual([
      'art. 2.3.5 lid 3',
      'art. 2.3.5 lid 6',
      'art. 2.3.5 lid 1 onder a',
      'art. 2.3.8 lid 3',
    ]);
    expect(gronden.at(-1)?.uitleg).toContain(
      'Wij vroegen u hierom op 9 februari 2027, 12 februari 2027 en 15 februari 2027.',
    );
    expect(voorschriftBijAfwijzing(afwijzing)).toBe(
      'Wmo 2015, art. 2.3.5 lid 3, art. 2.3.5 lid 6, art. 2.3.5 lid 1 onder a en art. 2.3.8 lid 3',
    );
    expect(voorschriftBijAfwijzing({ gronden: [], opvang: false })).toBe('Wmo 2015, art. 2.3.5');
  });
});
