import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NagebootsteKeten } from '../../../berichtenverkeer/adapters/keten/nagebootste-keten.js';
import { XsdOntbreekt } from '../../../berichtenverkeer/adapters/istandaard/xsd.js';
import { Standaardberichten } from '../../../berichtenverkeer/adapters/istandaard/standaardberichten.js';
import { OngeldigBericht } from '../../../berichtenverkeer/application/berichtenformaat.js';
import type { RelatieInBericht, Toewijzingsbericht } from '../../../berichtenverkeer/domain/toewijzingsbericht.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import { TESTINWONERS } from '../../../personen/adapters/testinwoners.js';
import { IjwBerichten } from './ijw-berichten.js';
import { IjwXsd } from './xsd.js';

// R-044 en R-045 van jeugd, concept-case V-J16: de JW301 is geldig tegen de XSD van iJw 3.2 (B-062) en noemt het kind en de
// gezagsdrager. De XSD's staan niet in de repository: ontbreken ze, dan faalt deze test met de aanwijzing om
// `bash scripts/ci/ijw-xsd.sh` te draaien.

const { kees } = TESTINWONERS;
const ADRES = { straat: 'Dorpsstraat', huisnummer: 12, postcode: '2515LR', plaats: 'Vlietdorp' };

const OUDER: RelatieInBericht = {
  nummer: '1',
  soort: 'ouder',
  naam: { voornamen: 'Olga', geslachtsnaam: 'Jansen' },
  contact: { adres: ADRES },
};

/** V-J16: ambulante jeugdhulp voor Kai, 2 uur per week. Alles verzonnen, behalve het test-BSN. */
const VJ16: Toewijzingsbericht = {
  afzender: '0518',
  ontvanger: '00000001',
  identificatie: '1',
  dagtekening: '2027-03-15',
  client: {
    bsn: kees.bsn,
    geboortedatum: '2016-05-01',
    geslacht: 'man',
    naam: { voornamen: 'Kai', geslachtsnaam: 'Jansen' },
    adres: ADRES,
  },
  relaties: [OUDER],
  product: {
    toewijzingsnummer: 1,
    categorie: '45',
    code: 'VJ45',
    toewijzingsdatum: '2027-03-15',
    toewijzingstijd: '11:00:00',
    ingangsdatum: '2027-04-01',
    einddatum: '2027-09-30',
    omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
  },
};

let xsd: IjwXsd;
let berichten: IjwBerichten;
beforeAll(() => {
  xsd = IjwXsd.laad();
  berichten = new IjwBerichten(xsd);
});
afterAll(() => xsd?.sluit());

function fout(doe: () => unknown): OngeldigBericht {
  try {
    doe();
  } catch (e) {
    if (e instanceof OngeldigBericht) return e;
    throw e;
  }
  throw new Error('verwachtte OngeldigBericht');
}

describe('de JW301 (R-044, V-J16)', () => {
  it('is geldig tegen de XSD, met het kind als cliënt en de ouder als relatie op het gedeelde adres', () => {
    const xml = berichten.maakToewijzingsbericht(VJ16);

    expect(xml).toContain('<BerichtCode>436</BerichtCode>');
    expect(xml).toContain('<ijw:Voornamen>Kai</ijw:Voornamen>');
    const relatie = /<Relaties>(.*)<\/Relaties>/.exec(xml)?.[1] ?? '';
    expect(relatie).toContain('<Nummer>1</Nummer><Soort>10</Soort><Naam>');
    expect(relatie).toContain('<ijw:Voornamen>Olga</ijw:Voornamen>');
    expect(relatie).toContain('<ijw:Straatnaam>Dorpsstraat</ijw:Straatnaam>');
    expect(xml).toContain('<ijw:Categorie>45</ijw:Categorie><ijw:Code>VJ45</ijw:Code>');
    expect(xml).not.toContain('iwmo');
    // Van de ouder alleen de naam en het contactgegeven: geen BSN, geboortedatum of geslacht.
    expect(relatie).not.toMatch(/Bsn|Geboortedatum|Geslacht>/);
  });

  it('een telefoonnummer is als contactgegeven genoeg (OP130), en dan staat er geen adres van de ouder in', () => {
    const xml = berichten.maakToewijzingsbericht({
      ...VJ16,
      relaties: [{ ...OUDER, contact: { telefoon: { landnummer: '0031', nummer: '0612345678' } } }],
    });
    const relatie = /<Relaties>(.*)<\/Relaties>/.exec(xml)?.[1] ?? '';
    expect(relatie).toContain(
      '<ijw:Telefoonnummer>0612345678</ijw:Telefoonnummer><ijw:Landnummer>0031</ijw:Landnummer>',
    );
    expect(relatie).not.toContain('Straatnaam');
  });

  it.each([undefined, []])(
    'zonder gezagsdrager weigert het systeem zelf, terwijl de XSD het toelaat (%s)',
    (relaties) => {
      const zonder = { ...VJ16, relaties };
      expect(new Standaardberichten(xsd).maakToewijzingsbericht(zonder)).toContain('<Client>');
      expect(fout(() => berichten.maakToewijzingsbericht(zonder)).fouten).toEqual([
        { element: 'Relatie', fout: 'mist de gezagsdrager' },
      ]);
    },
  );

  it('na een verzoek gaat de referentie van de aanbieder mee, en kent hij de gezagsdrager, dan staat die er niet in (R-114, GC-352)', () => {
    const product = { ...VJ16.product, referentieAanbieder: 'DB-77' };
    const xml = berichten.maakToewijzingsbericht({ ...VJ16, product, relaties: [], gezagsdragerBekend: true });
    expect(xml).toContain('</ToewijzingNummer><ReferentieAanbieder>DB-77</ReferentieAanbieder><Product>');
    expect(xml).not.toContain('<Relatie');
  });

  it.each([
    ['een productcategorie van de Wmo', { ...VJ16, product: { ...VJ16.product, categorie: '01' } }, 'Categorie'],
    ['een lege naam van de ouder', { ...VJ16, relaties: [{ ...OUDER, naam: { geslachtsnaam: '' } }] }, 'Achternaam'],
    [
      'een telefoonnummer met een streepje',
      { ...VJ16, relaties: [{ ...OUDER, contact: { telefoon: { landnummer: '0031', nummer: '06-12345678' } } }] },
      'Telefoonnummer',
    ],
  ])('%s wordt geweigerd, en de fout noemt het element en geen waarde', (_, bericht, element) => {
    const { fouten, message } = fout(() => berichten.maakToewijzingsbericht(bericht));
    expect(fouten.map((f) => f.element)).toContain(element);
    expect(message).not.toMatch(/06-12345678|Jansen/);
  });
});

describe('de JW302 (R-045)', () => {
  const keten = (gedrag: 'goedkeuren' | 'afkeuren') =>
    new NagebootsteKeten(
      berichten,
      async () => gedrag,
      async () => berichten.headerVanToewijzing(berichten.maakToewijzingsbericht(VJ16)),
      () => '2027-03-17',
    );
  const gemeente = 'vlietdorp' as GemeenteId;
  const bericht = () => ({ id: 'JU-1', identificatie: '1', inhoud: berichten.maakToewijzingsbericht(VJ16) });

  it.each([
    ['goedkeuren', 'goedgekeurd', []],
    ['afkeuren', 'afgekeurd', ['0001']],
  ] as const)('de nagebootste keten antwoordt bij %s met een geldige JW302', async (gedrag, uitkomst, retourcodes) => {
    expect(await keten(gedrag).biedAan(gemeente, bericht())).toBe('aangenomen');
    const inhoud = (await keten(gedrag).haalRetourOp(gemeente, bericht())) ?? '';
    expect(inhoud).toContain('<BerichtCode>437</BerichtCode>');
    expect(berichten.leesRetourbericht(inhoud)).toEqual({
      afzender: '0518',
      ontvanger: '00000001',
      identificatie: '1',
      dagtekening: '2027-03-15',
      identificatieRetour: 'R1',
      dagtekeningRetour: '2027-03-17',
      uitkomst,
      retourcodes,
    });
  });
});

it('zonder de XSD’s noemt de fout het script', () => {
  const map = mkdtempSync(join(tmpdir(), 'ijw-xsd-'));
  try {
    expect(() => IjwXsd.laad(map)).toThrow(XsdOntbreekt);
    expect(() => IjwXsd.laad(map)).toThrow(/bash scripts\/ci\/ijw-xsd\.sh/);
  } finally {
    rmSync(map, { recursive: true });
  }
});
