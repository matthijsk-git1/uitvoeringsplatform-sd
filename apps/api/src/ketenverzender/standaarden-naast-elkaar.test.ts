import { afterAll, beforeAll, expect, it } from 'vitest';
import { Standaardberichten } from '../berichtenverkeer/adapters/istandaard/standaardberichten.js';
import { OngeldigBericht } from '../berichtenverkeer/application/berichtenformaat.js';
import type { Toewijzingsbericht } from '../berichtenverkeer/domain/toewijzingsbericht.js';
import { IjwXsd } from '../jeugd/adapters/ijw/xsd.js';
import { TESTINWONERS } from '../personen/adapters/testinwoners.js';
import { IwmoXsd } from '../wmo-aanvraag/adapters/iwmo/xsd.js';

// De API en de ketenverzender laden de XSD's van iWmo en iJw in één proces (ADR-0044). Beide basisschema's heten
// `basisschema.xsd`; elk bericht moet tegen dat van de eigen standaard worden getoetst.

let iwmo: IwmoXsd;
let ijw: IjwXsd;
beforeAll(() => {
  iwmo = IwmoXsd.laad();
  ijw = IjwXsd.laad();
});
afterAll(() => {
  iwmo?.sluit();
  ijw?.sluit();
});

const bericht = (categorie: string): Toewijzingsbericht => ({
  afzender: '0518',
  ontvanger: '00000001',
  identificatie: '1',
  dagtekening: '2027-03-15',
  client: {
    bsn: TESTINWONERS.kees.bsn,
    geboortedatum: '2016-05-01',
    geslacht: 'onbekend',
    naam: { geslachtsnaam: 'Verzonnen' },
    adres: { straat: 'Dorpsstraat', huisnummer: 12, postcode: '2515LR', plaats: 'Vlietdorp' },
  },
  product: {
    toewijzingsnummer: 1,
    categorie,
    code: 'V1',
    toewijzingsdatum: '2027-03-15',
    toewijzingstijd: '11:00:00',
    ingangsdatum: '2027-04-01',
    einddatum: '2027-09-30',
    omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
  },
});

it('elke standaard toetst op haar eigen productcategorieën, in welke volgorde ze ook zijn geladen', () => {
  const wmo = new Standaardberichten(iwmo);
  const jeugd = new Standaardberichten(ijw);
  expect(wmo.maakToewijzingsbericht(bericht('01'))).toContain('wmo301');
  expect(jeugd.maakToewijzingsbericht(bericht('45'))).toContain('jw301');
  expect(() => wmo.maakToewijzingsbericht(bericht('45'))).toThrow(OngeldigBericht);
  expect(() => jeugd.maakToewijzingsbericht(bericht('01'))).toThrow(OngeldigBericht);
});

it('een bericht van de ene standaard is geen bericht van de andere', () => {
  const xml = new Standaardberichten(ijw).maakToewijzingsbericht(bericht('45'));
  expect(iwmo.metGeldigDocument('WMO301', xml, () => true).geldig).toBe(false);
});
