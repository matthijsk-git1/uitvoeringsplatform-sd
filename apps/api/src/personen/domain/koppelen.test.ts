import { describe, expect, it } from 'vitest';
import {
  type BestaandePersoon,
  beslisKoppeling,
  haaltElfproef,
  isBsn,
  MeerPersonenMetHetzelfdeBsn,
  parseBsn,
} from './koppelen.js';
import { TESTINWONERS } from '../adapters/testinwoners.js';
import {
  NAAMGENOOT_GEGEVENS,
  PAULA_GEGEVENS,
  TESTBSN_A,
  TESTBSN_B,
  TESTBSN_NAAMGENOOT,
  TESTBSN_ONBEKEND,
  TESTBSN_PAULA,
  TESTNUMMER_ZONDER_ELFPROEF,
} from '../../testhulp/bsn.testhulp.js';

// Personen uit de testset van RvIG (`adapters/testinwoners.ts`). P-1 is Paula Prins; haar naamgenoot heeft dezelfde
// voornaam, geslachtsnaam en geboortedatum, een ander BSN en een ander adres (GC-021 en GC-022).
const bsnA = parseBsn(TESTBSN_PAULA);
const bsnB = parseBsn(TESTBSN_NAAMGENOOT);
const { achternaam: ACHTERNAAM, geboortedatum: GEBOREN } = PAULA_GEGEVENS;
const paula: BestaandePersoon = { id: 'P-1', bsn: bsnA, achternaam: ACHTERNAAM, geboortedatum: GEBOREN };

const zonderBsn = (achternaam: string, geboortedatum: string) =>
  ({
    soort: 'zonder bsn',
    gegevens: {
      achternaam,
      voornamen: PAULA_GEGEVENS.voornamen,
      geboortedatum,
      postcode: NAAMGENOOT_GEGEVENS.postcode,
      huisnummer: NAAMGENOOT_GEGEVENS.huisnummer,
    },
  }) as const;

describe('R-006 koppelen van een persoon (ADR-0024 P4; besluiten Q5, Q6, K5)', () => {
  it('gelijk BSN: de bestaande persoon', () => {
    expect(beslisKoppeling({ soort: 'bsn', bsn: bsnA }, [paula])).toEqual({
      regel: 'R-006',
      uitkomst: 'bestaande persoon',
      persoon: 'P-1',
      grond: 'gelijk BSN',
    });
  });

  it('onbekend BSN: een nieuwe persoon', () => {
    expect(beslisKoppeling({ soort: 'bsn', bsn: bsnB }, [paula])).toEqual({
      regel: 'R-006',
      uitkomst: 'nieuwe persoon',
      grond: 'geen bestaande persoon met dit BSN',
    });
  });

  it('ander BSN met gelijke naam en geboortedatum: toch een nieuwe persoon, geen dubbel (Q6)', () => {
    expect(beslisKoppeling({ soort: 'bsn', bsn: bsnB }, [paula]).uitkomst).toBe('nieuwe persoon');
  });

  it('zonder BSN, gelijke achternaam en geboortedatum: nieuwe persoon met een mogelijke dubbel, ook bij een ander adres (Q5)', () => {
    expect(beslisKoppeling(zonderBsn(ACHTERNAAM, GEBOREN), [paula])).toEqual({
      regel: 'R-006',
      uitkomst: 'nieuwe persoon zonder BSN',
      grond: 'zonder BSN',
      mogelijkeDubbels: ['P-1'],
    });
  });

  it('zonder BSN, andere geboortedatum of achternaam: geen mogelijke dubbel', () => {
    expect(beslisKoppeling(zonderBsn(ACHTERNAAM, '1962-05-29'), [paula])).toMatchObject({ mogelijkeDubbels: [] });
    expect(beslisKoppeling(zonderBsn('Prinsen', GEBOREN), [paula])).toMatchObject({ mogelijkeDubbels: [] });
  });

  it('zonder BSN koppelt nooit zelf aan een bestaande persoon', () => {
    expect(beslisKoppeling(zonderBsn(ACHTERNAAM, GEBOREN), [paula]).uitkomst).not.toBe('bestaande persoon');
  });

  it('twee bestaande personen met hetzelfde BSN: niet kiezen (RG3)', () => {
    expect(() => beslisKoppeling({ soort: 'bsn', bsn: bsnA }, [paula, { ...paula, id: 'P-9' }])).toThrow(
      MeerPersonenMetHetzelfdeBsn,
    );
  });

  it('een BSN is negen cijfers, en een fout noemt het nummer niet', () => {
    expect(() => parseBsn('12345678')).toThrow('Geen geldig BSN');
    expect(() => parseBsn('12345678')).not.toThrow('12345678');
    expect(() => parseBsn('12345678a')).toThrow();
    expect(() => parseBsn(' 00000012')).toThrow();
  });
});

// De elfproef (B-034): met de cijfers s0 tot en met s8 is 9*s0 + 8*s1 + ... + 2*s7 - 1*s8 deelbaar door 11. Elk BSN
// heeft negen cijfers en haalt de elfproef (B-033).
describe('de elfproef van het BSN (R-006; B-033, B-034)', () => {
  it('de som met de gewichten 9 tot en met 2 en -1 is deelbaar door 11', () => {
    // Een voorbeeld om na te rekenen, met het testnummer van de testinwoner Kees (999990329):
    // 9*9 + 8*9 + 7*9 + 6*9 + 5*9 + 4*0 + 3*3 + 2*2 - 1*9 = 81 + 72 + 63 + 54 + 45 + 0 + 9 + 4 - 9 = 319 = 29 * 11.
    expect(haaltElfproef(TESTINWONERS.kees.bsn)).toBe(true);
    // Het laatste cijfer één lager: de som is 320, niet deelbaar door 11.
    expect(haaltElfproef('999990328')).toBe(false);
    // Twee cijfers verwisseld (de 3 en de 2): 81 + 72 + 63 + 54 + 45 + 0 + 6 + 6 - 9 = 318.
    expect(haaltElfproef('999990239')).toBe(false);
  });

  it('een nummer met voorloopnullen telt met al zijn negen cijfers', () => {
    // 2*1 - 1*2 = 0, deelbaar door 11.
    expect(haaltElfproef('000000012')).toBe(true);
    expect(haaltElfproef('000000013')).toBe(false);
  });

  it('de testinwoners en de gereserveerde testnummers zijn een BSN', () => {
    for (const bsn of [
      ...Object.values(TESTINWONERS).map((inwoner) => inwoner.bsn),
      TESTBSN_A,
      TESTBSN_B,
      TESTBSN_PAULA,
      TESTBSN_NAAMGENOOT,
      TESTBSN_ONBEKEND,
    ]) {
      expect(isBsn(bsn)).toBe(true);
      expect(parseBsn(bsn)).toBe(bsn);
    }
  });

  it('negen cijfers die de elfproef niet halen, zijn geen BSN; de fout noemt het nummer niet', () => {
    // Het nummer dat RvIG in de lijst met testnummers aanwijst voor een foutsituatie (B-031), en de synthetische
    // nummers van vóór stap B3.
    for (const nummer of [TESTNUMMER_ZONDER_ELFPROEF, '111111111', '999999999']) {
      expect(isBsn(nummer)).toBe(false);
      expect(() => parseBsn(nummer)).toThrow('Geen geldig BSN');
      expect(() => parseBsn(nummer)).not.toThrow(nummer);
    }
  });

  it('iets anders dan negen cijfers is geen BSN, ook als de som klopt', () => {
    // Acht cijfers met een som van 0 (2*1 - 1*2): ons contract vraagt negen cijfers, met de voorloopnul erbij.
    for (const waarde of ['00000012', '0000000012', '00000001a', '', '９９９９９０３２９']) {
      expect(isBsn(waarde)).toBe(false);
    }
  });
});
