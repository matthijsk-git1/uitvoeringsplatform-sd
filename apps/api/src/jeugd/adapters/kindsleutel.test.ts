import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { TESTINWONERS, TESTKINDEREN } from '../../personen/adapters/testinwoners.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { HmacKindsleutels, leesKindsleutelGeheim } from './kindsleutel.js';

// De sleutel van een kind (ADR-0043, optie 2A; dreigingsmodel `jeugd.md` JG-S2).
const namen = ['vlietdorp', 'heuvelstad'];
const VLIETDORP = parseGemeente('vlietdorp', namen);
const HEUVELSTAD = parseGemeente('heuvelstad', namen);
const KAROLIEN = parseBsn(TESTINWONERS.karolien.bsn);
const KAREL = parseBsn(TESTINWONERS.karel.bsn);
const KYONA = parseBsn(TESTKINDEREN.kyona.bsn);
const GEHEIM = 'een synthetisch geheim van genoeg tekens';
const sleutels = new HmacKindsleutels(GEHEIM);

describe('de sleutel van een kind', () => {
  it('is voor dezelfde ouder en hetzelfde kind steeds gelijk, en past', () => {
    const sleutel = sleutels.sleutel(VLIETDORP, KAROLIEN, KYONA);

    expect(sleutel).toBe(sleutels.sleutel(VLIETDORP, KAROLIEN, KYONA));
    expect(sleutel).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(sleutels.past(sleutel, VLIETDORP, KAROLIEN, KYONA)).toBe(true);
  });

  it('past niet bij een andere ouder, een ander kind, een andere gemeente of een ander geheim', () => {
    const sleutel = sleutels.sleutel(VLIETDORP, KAROLIEN, KYONA);

    expect(sleutels.past(sleutel, VLIETDORP, KAREL, KYONA)).toBe(false);
    expect(sleutels.past(sleutel, VLIETDORP, KAROLIEN, KAREL)).toBe(false);
    expect(sleutels.past(sleutel, HEUVELSTAD, KAROLIEN, KYONA)).toBe(false);
    expect(new HmacKindsleutels(`${GEHEIM}!`).past(sleutel, VLIETDORP, KAROLIEN, KYONA)).toBe(false);
  });

  it.each(['', 'x', 'é'.repeat(43), 'a'.repeat(43)])('een verzonnen sleutel past niet: %j', (sleutel) => {
    expect(sleutels.past(sleutel, VLIETDORP, KAROLIEN, KYONA)).toBe(false);
  });

  it('bevat geen BSN', () => {
    const sleutel = sleutels.sleutel(VLIETDORP, KAROLIEN, KYONA);
    const tekst = `${sleutel} ${Buffer.from(sleutel, 'base64url').toString('latin1')}`;
    expect(tekst).not.toContain(KYONA);
    expect(tekst).not.toContain(KAROLIEN);
  });
});

describe('het geheim', () => {
  it('is verplicht en minstens 32 tekens; de fout noemt de waarde niet', () => {
    expect(leesKindsleutelGeheim({ KINDSLEUTEL_GEHEIM: GEHEIM })).toBe(GEHEIM);
    for (const omgeving of [{}, { KINDSLEUTEL_GEHEIM: '' }, { KINDSLEUTEL_GEHEIM: 'te-kort' }]) {
      expect(() => leesKindsleutelGeheim(omgeving)).toThrow(
        /^Ongeldige of ontbrekende configuratie: KINDSLEUTEL_GEHEIM$/,
      );
    }
  });
});
