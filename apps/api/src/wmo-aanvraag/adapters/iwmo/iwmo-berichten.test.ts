import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { alsBrpPersoon } from '../../../personen/adapters/gesimuleerde-brp.js';
import { NAAMGENOTEN, type Testinwoner, TESTINWONERS } from '../../../personen/adapters/testinwoners.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { OngeldigBericht } from '../../../berichtenverkeer/application/berichtenformaat.js';
import { maakToewijzing, stelToewijzingsberichtOp } from '../../domain/toewijzing.js';
import type { Toewijzingsbericht } from '../../../berichtenverkeer/domain/toewijzingsbericht.js';
import { IwmoBerichten } from './iwmo-berichten.js';
import { BERICHT_MAX_BYTES, IwmoXsd, IwmoXsdOntbreekt } from './xsd.js';

// R-031 en R-032, concept-case GC-161: het toewijzingsbericht is XML die geldig is tegen de XSD van iWmo 3.2 (B-056),
// met de verplichte delen en het product. De XSD's staan niet in de repository (ADR-0039): ontbreken ze, dan faalt
// deze test met de aanwijzing om `bash scripts/ci/iwmo-xsd.sh` te draaien; ze slaat nooit stil over.

const kees = TESTINWONERS.kees;

/** GC-161: Kees de Hoop, hulp bij het huishouden, 3 uur per week, bekendgemaakt op 2027-02-15 om 11:00. */
const VK4: Toewijzingsbericht = {
  afzender: '0518',
  ontvanger: '98000001',
  identificatie: 'UB-1',
  dagtekening: '2027-02-15',
  client: {
    bsn: kees.bsn,
    geboortedatum: kees.geboortedatum,
    geslacht: 'man',
    naam: { geslachtsnaam: 'Hoop', voorvoegsel: 'de', voornamen: kees.voornamen },
    adres: { straat: kees.straat, huisnummer: 135, postcode: kees.postcode, plaats: kees.woonplaats },
  },
  product: {
    toewijzingsnummer: 1,
    categorie: '01',
    code: 'HH001',
    toewijzingsdatum: '2027-02-15',
    toewijzingstijd: '11:00:00',
    ingangsdatum: '2027-03-01',
    einddatum: '2027-08-31',
    omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
  },
};

const RETOUR = {
  afzender: '0518',
  ontvanger: '98000001',
  identificatie: 'UB-1',
  dagtekening: '2027-02-15',
  identificatieRetour: 'RB-1',
  dagtekeningRetour: '2027-02-16',
};

let xsd: IwmoXsd;
let berichten: IwmoBerichten;

beforeAll(() => {
  xsd = IwmoXsd.laad();
  berichten = new IwmoBerichten(xsd);
});
afterAll(() => xsd?.sluit());

function fouten(doe: () => unknown): OngeldigBericht {
  try {
    doe();
  } catch (e) {
    if (e instanceof OngeldigBericht) return e;
    throw e;
  }
  throw new Error('verwachtte OngeldigBericht');
}

describe('het toewijzingsbericht als WMO301 (R-031, GC-161)', () => {
  it('is geldig tegen de XSD en noemt de header, de cliënt en het product', () => {
    const xml = berichten.maakToewijzingsbericht(VK4);

    expect(xml).toContain(
      '<BerichtCode>414</BerichtCode><BerichtVersie>3</BerichtVersie><BerichtSubversie>2</BerichtSubversie>',
    );
    expect(xml).toContain('<Afzender>0518</Afzender><Ontvanger>98000001</Ontvanger>');
    expect(xml).toContain(
      '<iwmo:Identificatie>UB-1</iwmo:Identificatie><iwmo:Dagtekening>2027-02-15</iwmo:Dagtekening>',
    );
    expect(xml).toContain(
      '<iwmo:BasisschemaXsdVersie>1.0.0</iwmo:BasisschemaXsdVersie><iwmo:BerichtXsdVersie>1.0.0</iwmo:BerichtXsdVersie>',
    );
    expect(xml).toContain(
      `<Bsn>${kees.bsn}</Bsn><Geboortedatum><iwmo:Datum>1967-04-19</iwmo:Datum></Geboortedatum><Geslacht>1</Geslacht>`,
    );
    expect(xml).toContain('<iwmo:Achternaam>Hoop</iwmo:Achternaam><iwmo:Voorvoegsel>de</iwmo:Voorvoegsel>');
    expect(xml).toContain('<Soort>01</Soort><Adres><iwmo:Huis><iwmo:Huisnummer>135</iwmo:Huisnummer></iwmo:Huis>');
    expect(xml).toContain('<iwmo:Postcode>2515LR</iwmo:Postcode><iwmo:Straatnaam>Groenewegje</iwmo:Straatnaam>');
    expect(xml).toContain(
      '<ToewijzingNummer>1</ToewijzingNummer><Product><iwmo:Categorie>01</iwmo:Categorie><iwmo:Code>HH001</iwmo:Code></Product>',
    );
    expect(xml).toContain('<Toewijzingsdatum>2027-02-15</Toewijzingsdatum><Toewijzingstijd>11:00:00</Toewijzingstijd>');
    expect(xml).toContain('<Ingangsdatum>2027-03-01</Ingangsdatum><Einddatum>2027-08-31</Einddatum>');
    expect(xml).toContain(
      '<iwmo:Volume>3</iwmo:Volume><iwmo:Eenheid>04</iwmo:Eenheid><iwmo:Frequentie>2</iwmo:Frequentie>',
    );
  });

  // Stap C3: het bericht komt uit de gesimuleerde BRP (ADR-0025, aanvulling 2026-12-12). Elke persoon die de PoC kent,
  // moet een geldig bericht geven: anders mislukt het bekendmaken van zijn beschikking (ADR-0038, optie 3A).
  it('elke persoon uit de gesimuleerde BRP geeft, via het domein, een bericht dat geldig is tegen de XSD', () => {
    const toewijzing = maakToewijzing({
      id: 'TW-1',
      aanvraag: 'A-1',
      melding: 'M-1',
      toewijzingsnummer: 1,
      product: {
        aanbieder: 'aanbieder-vlietdorp',
        agbCode: '00000001',
        categorie: '01',
        code: 'VH01',
      },
      bekendgemaaktOp: '2027-02-15T10:00:00.000Z',
      inhoud: {
        uitkomst: 'toekenning',
        afwijzing: null,
        motivering: 'Synthetische motivering.',
        ingangsdatum: kalenderdatum('2027-03-01'),
        einddatum: kalenderdatum('2027-08-31'),
        omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
        redenNietViaBerichtenverkeer: null,
      },
    });
    if (toewijzing === undefined) throw new Error('geen toewijzing');
    const personen: readonly Testinwoner[] = [...Object.values(TESTINWONERS), ...Object.values(NAAMGENOTEN)];
    expect(personen.length).toBeGreaterThanOrEqual(5);

    for (const persoon of personen) {
      const brp = alsBrpPersoon(persoon);
      const bericht = stelToewijzingsberichtOp({
        toewijzing,
        gemeentecode: persoon.gemeentecode,
        agbCode: '00000001',
        identificatie: '1',
        cliënt: {
          bsn: persoon.bsn,
          geboortedatum: brp.geboortedatum,
          geslacht: brp.geslacht,
          voornamen: brp.voornamen,
          voorvoegsel: brp.voorvoegsel,
          geslachtsnaam: brp.geslachtsnaam,
          straat: brp.straat,
          huisnummer: brp.huisnummerGetal,
          huisletter: brp.huisletter,
          postcode: brp.postcode,
          plaats: brp.woonplaats,
        },
      });
      if (bericht === undefined) throw new Error('geen bericht');

      const xml = berichten.maakToewijzingsbericht(bericht);

      expect(xml, persoon.persoonslijst).toContain(`<iwmo:Achternaam>${persoon.geslachtsnaam}</iwmo:Achternaam>`);
      expect(xml.includes('<iwmo:Voorvoegsel>'), persoon.persoonslijst).toBe(persoon.voorvoegsel !== undefined);
      expect(xml.includes('<iwmo:Huisletter>'), persoon.persoonslijst).toBe(persoon.huisletter !== undefined);
      expect(xml, persoon.persoonslijst).toContain(`<Geslacht>${persoon.geslacht === 'man' ? 1 : 2}</Geslacht>`);
    }
  });

  it('bevat geen optionele delen: geen relaties, juridische status, vertegenwoordiging, commentaar of budget (K6)', () => {
    const xml = berichten.maakToewijzingsbericht(VK4);

    for (const element of [
      'Relaties',
      'JuridischeStatus',
      'WettelijkeVertegenwoordiging',
      'Commentaar',
      'Communicatie',
      'Budget',
      'Telefoon',
      'Emailadres',
    ]) {
      expect(xml).not.toContain(`<${element}>`);
    }
  });

  it('schrijft een apostrof, een ampersand en een haakje als tekst, niet als opmaak', () => {
    const xml = berichten.maakToewijzingsbericht({
      ...VK4,
      client: {
        ...VK4.client,
        naam: { geslachtsnaam: "O'Brien & <Zn>" },
        adres: { ...VK4.client.adres, plaats: "'s-Gravenhage" },
      },
    });

    expect(xml).toContain("<iwmo:Achternaam>O'Brien &amp; &lt;Zn&gt;</iwmo:Achternaam>");
    expect(xml).toContain("<iwmo:Plaatsnaam>'s-Gravenhage</iwmo:Plaatsnaam>");
  });

  it.each([
    ['een BSN van acht cijfers', { ...VK4, client: { ...VK4.client, bsn: '12345678' } }, 'Bsn'],
    ['een AGB-code met een letter', { ...VK4, ontvanger: '9800000A' }, 'Ontvanger'],
    [
      'een toewijzingsnummer van tien cijfers',
      { ...VK4, product: { ...VK4.product, toewijzingsnummer: 1_000_000_000 } },
      'ToewijzingNummer',
    ],
    ['een productcode van zes posities', { ...VK4, product: { ...VK4.product, code: 'HH0001' } }, 'Code'],
    ['een categorie buiten de lijst', { ...VK4, product: { ...VK4.product, categorie: '99' } }, 'Categorie'],
    [
      'een tijd met een tijdzone',
      { ...VK4, product: { ...VK4.product, toewijzingstijd: '11:00:00Z' } },
      'Toewijzingstijd',
    ],
    ['een datum die niet bestaat', { ...VK4, product: { ...VK4.product, ingangsdatum: '2027-02-30' } }, 'Ingangsdatum'],
    [
      'een straatnaam langer dan de standaard toelaat',
      { ...VK4, client: { ...VK4.client, adres: { ...VK4.client.adres, straat: 'Burgemeester van Zandvlietlaan' } } },
      'Straatnaam',
    ],
    ['een identificatie van dertien posities', { ...VK4, identificatie: 'UB-1234567890' }, 'Identificatie'],
  ] as const)('weigert %s, en noemt het element', (_naam, bericht, element) => {
    const fout = fouten(() => berichten.maakToewijzingsbericht(bericht));

    expect(fout.soort).toBe('toewijzingsbericht');
    expect(fout.fouten.map((f) => f.element)).toContain(element);
  });

  it('noemt in de fout nooit een waarde uit het bericht (geen persoonsgegevens in een log)', () => {
    const fout = fouten(() =>
      berichten.maakToewijzingsbericht({
        ...VK4,
        client: {
          ...VK4.client,
          bsn: '12345678',
          naam: { geslachtsnaam: ' ' },
          adres: { ...VK4.client.adres, postcode: '2515LR-TELANG' },
        },
      }),
    );

    expect(fout.fouten.map((f) => f.element)).toEqual(expect.arrayContaining(['Bsn', 'Achternaam', 'Postcode']));
    for (const waarde of ['12345678', '2515LR-TELANG', kees.voornamen, kees.straat, kees.geboortedatum]) {
      expect(fout.message).not.toContain(waarde);
    }
  });

  it('weigert een stuurteken in een naam, zonder de naam te noemen', () => {
    const fout = fouten(() =>
      berichten.maakToewijzingsbericht({ ...VK4, client: { ...VK4.client, naam: { geslachtsnaam: 'Geheim\u0001' } } }),
    );

    expect(fout.fouten).toEqual([{ element: 'iwmo:Achternaam', fout: 'een teken dat XML niet toelaat' }]);
    expect(fout.message).not.toContain('Geheim');
  });
});

describe('het retourbericht als WMO302 (R-032)', () => {
  it('zonder retourcodes: goedgekeurd, met de identificatie van het heenbericht (IV028)', () => {
    const retour = berichten.leesRetourbericht(berichten.maakRetourbericht({ ...RETOUR, retourcodes: [] }));

    expect(retour).toEqual({ ...RETOUR, uitkomst: 'goedgekeurd', retourcodes: [] });
  });

  it('met een code op de header: afgekeurd, met de code', () => {
    const retour = berichten.leesRetourbericht(berichten.maakRetourbericht({ ...RETOUR, retourcodes: ['0001'] }));

    expect(retour.uitkomst).toBe('afgekeurd');
    expect(retour.retourcodes).toEqual(['0001']);
  });

  it('met een cliënt erin: afgekeurd, met de codes van de klassen zonder "geen opmerking" (OP065)', () => {
    const metClient = berichten.maakRetourbericht({ ...RETOUR, retourcodes: [] }).replace(
      '</Header>',
      '</Header>' +
        berichten
          .maakToewijzingsbericht(VK4)
          .replace(/^[\s\S]*<Client>/, '<Client>')
          .replace(/<\/Bericht>\s*$/, '')
          .replace('</Adres>', '</Adres><RetourCodes><RetourCode>0200</RetourCode></RetourCodes>')
          .replace(
            '</ToegewezenProduct>',
            '<RetourCodes><RetourCode>9069</RetourCode><RetourCode>9071</RetourCode></RetourCodes></ToegewezenProduct>',
          )
          .replace('</Client>', '<RetourCodes><RetourCode>0200</RetourCode></RetourCodes></Client>'),
    );

    const retour = berichten.leesRetourbericht(metClient);

    expect(retour.uitkomst).toBe('afgekeurd');
    expect(retour.retourcodes).toEqual(['9069', '9071']);
  });

  it('weigert een retourcode die de standaard niet kent', () => {
    const fout = fouten(() => berichten.maakRetourbericht({ ...RETOUR, retourcodes: ['1234'] }));

    expect(fout.fouten.map((f) => f.element)).toContain('RetourCode');
  });

  it.each([
    ['geen XML', 'dit is geen xml', 'geen welgevormde XML'],
    [
      'een toewijzingsbericht in plaats van een retourbericht',
      () => berichten.maakToewijzingsbericht(VK4),
      'is geen bericht van deze soort',
    ],
    [
      'een DTD met een externe entiteit (XXE)',
      () =>
        berichten
          .maakRetourbericht({ ...RETOUR, retourcodes: [] })
          .replace('<Bericht', '<!DOCTYPE Bericht [<!ENTITY x SYSTEM "file:///etc/passwd">]>\n<Bericht')
          .replace('RB-1', '&x;'),
      'een DTD is niet toegestaan',
    ],
    [
      'een DTD met een eigen entiteit',
      () =>
        berichten
          .maakRetourbericht({ ...RETOUR, retourcodes: [] })
          .replace('<Bericht', '<!DOCTYPE Bericht [<!ENTITY x "RB-2">]>\n<Bericht')
          .replace('RB-1', '&x;'),
      'een DTD is niet toegestaan',
    ],
    ['een bericht boven de grens', () => `<a>${'x'.repeat(BERICHT_MAX_BYTES)}</a>`, 'te groot'],
  ] as const)('weigert %s', (_naam, inhoud, verwacht) => {
    const fout = fouten(() => berichten.leesRetourbericht(typeof inhoud === 'string' ? inhoud : inhoud()));

    expect(fout.soort).toBe('retourbericht');
    expect(fout.fouten.map((f) => f.fout)).toContain(verwacht);
  });

  it('noemt bij een ongeldig retourbericht geen waarde uit het bericht', () => {
    const fout = fouten(() =>
      berichten.leesRetourbericht(
        berichten.maakRetourbericht({ ...RETOUR, retourcodes: [] }).replace('<Afzender>0518<', '<Afzender>GEHEIM<'),
      ),
    );

    expect(fout.fouten.map((f) => f.element)).toContain('Afzender');
    expect(fout.message).not.toContain('GEHEIM');
  });

  it('blijft werken na veel berichten: documenten worden vrijgegeven', () => {
    const xml = berichten.maakRetourbericht({ ...RETOUR, retourcodes: ['0001'] });

    for (let i = 0; i < 500; i += 1) expect(berichten.leesRetourbericht(xml).uitkomst).toBe('afgekeurd');
  });
});

describe("de XSD's van iWmo (ADR-0039)", () => {
  it('een lege map geeft de aanwijzing om het script te draaien', () => {
    const map = mkdtempSync(join(tmpdir(), 'iwmo-leeg-'));
    try {
      expect(() => IwmoXsd.laad(map)).toThrow(IwmoXsdOntbreekt);
      expect(() => IwmoXsd.laad(map)).toThrow(/bash scripts\/ci\/iwmo-xsd\.sh/);
    } finally {
      rmSync(map, { recursive: true });
    }
  });

  it('een bestand met een andere inhoud dan B-056 wordt geweigerd', () => {
    const map = mkdtempSync(join(tmpdir(), 'iwmo-anders-'));
    try {
      writeFileSync(join(map, 'Basisschema.xsd'), '<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"/>');
      expect(() => IwmoXsd.laad(map)).toThrow(/andere checksum/);
    } finally {
      rmSync(map, { recursive: true });
    }
  });

  it('leest de versies van de XSD uit de XSD zelf', () => {
    expect(xsd.versies).toEqual({
      WMO301: { basisschema: '1.0.0', bericht: '1.0.0' },
      WMO302: { basisschema: '1.0.0', bericht: '1.0.0' },
    });
  });
});
