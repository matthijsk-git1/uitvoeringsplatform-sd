import { describe, expect, it } from 'vitest';
import type { Afwijzingsinvoer } from '../../afwijzen/domain/gronden.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  grondenInHetBesluit,
  magZonderVolledigeBeoordeling,
  mogelijkeGronden,
  pastBijDeWoonplaats,
  toetsJeugdafwijzing,
  voorschriftBijAfwijzing,
} from './afwijzing.js';

// R-093 (docs/context/jeugd/regels.md). Synthetische inhoud. Wat elk domein deelt, staat in `afwijzen/domain/`.
const ARTIKEL = 'Verordening jeugdhulp Vlietdorp 2027 (synthetisch), art. 5';
const FEITEN = {
  aanvraagdatum: kalenderdatum('2027-02-08'),
  vandaag: kalenderdatum('2027-03-08'),
  artikelVerordening: ARTIKEL,
};
const lees = (invoer: Afwijzingsinvoer, anders: Partial<Record<'artikelVerordening', null>> = {}) => {
  const toets = toetsJeugdafwijzing(invoer, { ...FEITEN, ...anders });
  return toets.geldig ? toets.afwijzing : toets.fout;
};
const keuze = (invoer: Afwijzingsinvoer) => {
  const uit = lees(invoer);
  if (typeof uit === 'string') throw new Error(uit);
  return uit;
};

describe('de gronden', () => {
  it('eigen mogelijkheden kan alleen als de gemeente het artikel uit haar verordening invulde', () => {
    expect(mogelijkeGronden(null)).toEqual(['andere wet', 'andere gemeente', 'werkt niet mee']);
    expect(mogelijkeGronden(ARTIKEL)).toHaveLength(4);
    expect(lees({ gronden: ['eigen mogelijkheden'] }, { artikelVerordening: null })).toBe(
      'artikel verordening ontbreekt',
    );
    expect(lees({ gronden: ['andere wet'] }, { artikelVerordening: null })).toMatchObject({ gronden: ['andere wet'] });
  });

  it('leeg mag, en een grond die niet bestaat of dubbel is niet', () => {
    expect(lees({})).toEqual({ gronden: [], gevraagd: null, gevraagdOp: [], steuntOpAfwijkendeGegevens: null });
    expect(lees({ gronden: ['te duur'] })).toBe('grond staat niet in de lijst');
    expect(lees({ gronden: ['andere wet', 'andere wet'] })).toBe('grond dubbel');
  });

  it('de gemeente kan niets hebben gevraagd voor de aanvraag', () => {
    expect(lees({ gronden: ['werkt niet mee'], gevraagdOp: ['2027-02-07'] })).toBe('dag van vragen voor de aanvraag');
    expect(lees({ gronden: ['werkt niet mee'], gevraagdOp: ['2027-03-09'] })).toBe('dag van vragen in de toekomst');
  });

  it('alleen wie niet meewerkt, maakt een onvolledige beoordeling mogelijk', () => {
    expect(magZonderVolledigeBeoordeling(null)).toBe(false);
    expect(magZonderVolledigeBeoordeling({ gronden: ['andere wet'] })).toBe(false);
    expect(magZonderVolledigeBeoordeling({ gronden: ['andere wet', 'werkt niet mee'] })).toBe(true);
  });

  it.each([
    [['andere gemeente'], 'in een andere gemeente', true],
    [['andere wet', 'andere gemeente'], 'in een andere gemeente', true],
    [['andere wet'], 'in een andere gemeente', false],
    [['andere gemeente'], 'in deze gemeente', false],
    [['andere wet'], 'in deze gemeente', true],
    [[], 'in een andere gemeente', true],
  ] as const)('%j bij een woonplaats %s: %s', (gronden, woonplaats, past) => {
    expect(pastBijDeWoonplaats({ gronden }, woonplaats)).toBe(past);
  });
});

describe('wat er in het besluit staat', () => {
  it('elke grond met haar artikel, en bij eigen mogelijkheden ook dat uit de verordening', () => {
    const afwijzing = keuze({
      gronden: ['werkt niet mee', 'andere gemeente', 'andere wet', 'eigen mogelijkheden'],
      gevraagd: 'Een gesprek met Kai',
      gevraagdOp: ['2027-02-24', '2027-02-15'],
    });
    const teksten = grondenInHetBesluit(afwijzing, ARTIKEL);
    expect(teksten.map((t) => [t.grond, t.artikel])).toEqual([
      ['eigen mogelijkheden', `art. 2.3 lid 1, en ${ARTIKEL}`],
      ['andere wet', 'art. 1.2 lid 1'],
      ['andere gemeente', 'art. 2.3 lid 1'],
      ['werkt niet mee', 'art. 8.1.2 lid 3'],
    ]);
    expect(teksten[3]?.uitleg).toContain('Wij vroegen hierom op 15 februari 2027 en 24 februari 2027.');
  });

  it('het wettelijk voorschrift noemt elk artikel één keer', () => {
    const voorschrift = (...gronden: string[]) => voorschriftBijAfwijzing(keuze({ gronden }), ARTIKEL);
    expect(voorschrift()).toBe('Jeugdwet, art. 2.3');
    expect(voorschrift('andere wet')).toBe('Jeugdwet, art. 1.2 lid 1');
    expect(voorschrift('eigen mogelijkheden', 'andere gemeente')).toBe(`Jeugdwet, art. 2.3 lid 1; ${ARTIKEL}`);
    expect(voorschrift('eigen mogelijkheden', 'werkt niet mee')).toBe(
      `Jeugdwet, art. 2.3 lid 1 en art. 8.1.2 lid 3; ${ARTIKEL}`,
    );
  });
});
