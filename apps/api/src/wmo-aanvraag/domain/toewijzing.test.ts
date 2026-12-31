import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { TESTBSN_A } from '../../testhulp/bsn.testhulp.js';
import type { Conceptinhoud } from './conceptbeschikking.js';
import { maakToewijzing, stelToewijzingsberichtOp } from './toewijzing.js';
import { tijdInNederland } from '../../kalender/domain/dag-in-nederland.js';

// R-031; concept-cases GC-158, GC-160 en GC-161 (docs/context/wmo-aanvraag/golden-cases/). Synthetische gegevens.
const inhoud: Conceptinhoud = {
  uitkomst: 'toekenning',
  afwijzing: null,
  motivering: 'Synthetische motivering.',
  ingangsdatum: kalenderdatum('2027-03-01'),
  einddatum: kalenderdatum('2027-08-31'),
  omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
  redenNietViaBerichtenverkeer: null,
};
const product = {
  aanbieder: 'aanbieder-vlietdorp',
  agbCode: '00000001',
  categorie: '01',
  code: 'VH01',
  laatsteDag: null,
};
const basis = {
  id: 'TW-1',
  aanvraag: 'A-1',
  melding: 'M-1',
  toewijzingsnummer: 41,
  product,
  bekendgemaaktOp: '2027-02-15T11:00:00+01:00',
};
const cliënt = {
  bsn: TESTBSN_A,
  geboortedatum: '1967-04-19',
  geslacht: 'man' as const,
  voornamen: 'Sam',
  voorvoegsel: 'de',
  geslachtsnaam: 'Voorbeeld',
  straat: 'Voorbeeldstraat',
  huisnummer: 12,
  huisletter: 'B',
  postcode: '0000ZZ',
  plaats: 'Vlietdorp',
};

describe('de toewijzing bij een beschikking (R-031)', () => {
  it('GC-158: neemt het product van de gemeente en de datums en de omvang uit de beschikking over', () => {
    expect(maakToewijzing({ ...basis, inhoud })).toEqual({
      id: 'TW-1',
      aanvraag: 'A-1',
      melding: 'M-1',
      toewijzingsnummer: 41,
      aanbieder: 'aanbieder-vlietdorp',
      categorie: '01',
      code: 'VH01',
      toegewezenOp: '2027-02-15T11:00:00+01:00',
      ingangsdatum: '2027-03-01',
      einddatum: '2027-08-31',
      omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
      redenNietViaBerichtenverkeer: null,
    });
  });

  it('geeft niets bij een onvolledige inhoud', () => {
    expect(maakToewijzing({ ...basis, inhoud: { ...inhoud, einddatum: null } })).toBeUndefined();
    expect(maakToewijzing({ ...basis, inhoud: { ...inhoud, ingangsdatum: null } })).toBeUndefined();
    for (const omvang of [
      { ...inhoud.omvang, volume: null },
      { ...inhoud.omvang, eenheid: null },
      { ...inhoud.omvang, frequentie: null },
    ]) {
      expect(maakToewijzing({ ...basis, inhoud: { ...inhoud, omvang } })).toBeUndefined();
    }
  });
});

describe('het toewijzingsbericht bij een toewijzing (R-031)', () => {
  const toewijzing = maakToewijzing({ ...basis, inhoud });
  if (toewijzing === undefined) throw new Error('geen toewijzing');
  const gegevens = { toewijzing, gemeentecode: '0518', agbCode: '00000001', identificatie: '7', cliënt };

  it('GC-161: de header, de cliënt uit de BRP en het ene product; de dagtekening is de dag van bekendmaken', () => {
    expect(stelToewijzingsberichtOp(gegevens)).toEqual({
      afzender: '0518',
      ontvanger: '00000001',
      identificatie: '7',
      dagtekening: '2027-02-15',
      client: {
        bsn: TESTBSN_A,
        geboortedatum: '1967-04-19',
        geslacht: 'man',
        naam: { geslachtsnaam: 'Voorbeeld', voorvoegsel: 'de', voornamen: 'Sam' },
        adres: { straat: 'Voorbeeldstraat', huisnummer: 12, huisletter: 'B', postcode: '0000ZZ', plaats: 'Vlietdorp' },
      },
      product: {
        toewijzingsnummer: 41,
        categorie: '01',
        code: 'VH01',
        toewijzingsdatum: '2027-02-15',
        toewijzingstijd: '11:00:00',
        ingangsdatum: '2027-03-01',
        einddatum: '2027-08-31',
        omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
      },
    });
  });

  it('GC-161: niets uit de motivering, en zonder voorvoegsel of huisletter staan die er niet in', () => {
    const bericht = stelToewijzingsberichtOp({
      ...gegevens,
      cliënt: { ...cliënt, voorvoegsel: undefined, huisletter: undefined },
    });

    expect(JSON.stringify(bericht)).not.toContain('motivering');
    expect(bericht?.client.naam).toEqual({ geslachtsnaam: 'Voorbeeld', voornamen: 'Sam' });
    expect(bericht?.client.adres).not.toHaveProperty('huisletter');
  });

  it('GC-160: een toewijzing die niet via het berichtenverkeer gaat, heeft geen bericht', () => {
    const zonderBericht = maakToewijzing({
      ...basis,
      inhoud: { ...inhoud, redenNietViaBerichtenverkeer: 'Synthetische reden.' },
    });
    if (zonderBericht === undefined) throw new Error('geen toewijzing');

    expect(zonderBericht.redenNietViaBerichtenverkeer).toBe('Synthetische reden.');
    expect(stelToewijzingsberichtOp({ ...gegevens, toewijzing: zonderBericht })).toBeUndefined();
  });

  it('de toewijzingsdatum en -tijd zijn Nederlandse tijd, ook rond middernacht en in de zomertijd', () => {
    expect(tijdInNederland('2027-02-15T23:30:05Z')).toBe('00:30:05');
    expect(tijdInNederland('2027-07-01T22:15:00Z')).toBe('00:15:00');
    const laat = stelToewijzingsberichtOp({
      ...gegevens,
      toewijzing: { ...toewijzing, toegewezenOp: '2027-02-15T23:30:05Z' },
    });
    expect(laat?.dagtekening).toBe('2027-02-16');
    expect(laat?.product.toewijzingsdatum).toBe('2027-02-16');
    expect(laat?.product.toewijzingstijd).toBe('00:30:05');
    expect(() => tijdInNederland('2027-02-15T11:00:00')).toThrow(/tijdzone/);
  });
});
