import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  isEigenZaak,
  MOTIVERING_MAX,
  eenheidUitOpslag,
  frequentieUitOpslag,
  ontbrekendeDelen,
  REDEN_NIET_VIA_BERICHTENVERKEER_MAX,
  isOpHuidigeInrichting,
  isOpLaatsteVerslag,
  redenVervallen,
  standVan,
  type Conceptinvoer,
  toetsConceptinvoer,
  vasteBlokken,
  zagLaatsteVerslag,
  zelfdeInhoud,
} from './conceptbeschikking.js';

// R-028 en R-029 (docs/context/wmo-aanvraag/regels.md). Synthetische gegevens zoals in de concept-cases GC-144 tot en
// met GC-149: toekenning van hulp bij het huishouden, 2027-03-01 tot en met 2027-08-31, 3 uur per week.
const VOLLEDIG = {
  motivering: 'Synthetische motivering: uit het onderzoek volgt dat ondersteuning nodig is.',
  ingangsdatum: '2027-03-01',
  einddatum: '2027-08-31',
  omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
};

const FEITEN = { meldingsdatum: kalenderdatum('2027-01-11'), vandaag: kalenderdatum('2027-02-09'), opvang: false };
const toets = (invoer: Conceptinvoer) => toetsConceptinvoer(invoer, FEITEN);

const inhoudVan = (invoer: Conceptinvoer) => {
  const uitkomst = toets(invoer);
  if (!uitkomst.geldig) throw new Error(uitkomst.fout);
  return uitkomst.inhoud;
};

describe('R-028 de vorm van het concept', () => {
  it('een volledig concept: geldig, niets ontbreekt', () => {
    const inhoud = inhoudVan(VOLLEDIG);

    expect(inhoud).toEqual({
      ...VOLLEDIG,
      uitkomst: 'toekenning',
      afwijzing: null,
      redenNietViaBerichtenverkeer: null,
    });
    expect(ontbrekendeDelen(inhoud)).toEqual([]);
  });

  it('een leeg concept mag; alles ontbreekt dan om aan te bieden (zoals R-012)', () => {
    const inhoud = inhoudVan({});

    expect(inhoud).toEqual({
      uitkomst: 'toekenning',
      afwijzing: null,
      motivering: null,
      ingangsdatum: null,
      einddatum: null,
      omvang: { volume: null, eenheid: null, frequentie: null },
      redenNietViaBerichtenverkeer: null,
    });
    expect(ontbrekendeDelen(inhoud)).toEqual(['motivering', 'ingangsdatum', 'einddatum', 'omvang']);
  });

  it('een motivering van alleen spaties telt als leeg (GC-146)', () => {
    expect(ontbrekendeDelen(inhoudVan({ ...VOLLEDIG, motivering: '   \n ' }))).toEqual(['motivering']);
  });

  it('de omvang ontbreekt als een van de drie delen ontbreekt', () => {
    expect(ontbrekendeDelen(inhoudVan({ ...VOLLEDIG, omvang: { volume: 3, eenheid: 'uur' } }))).toEqual(['omvang']);
  });

  it.each([
    [{ ingangsdatum: '2027-02-30' }, 'ingangsdatum is geen datum'],
    [{ einddatum: 'morgen' }, 'einddatum is geen datum'],
    [{ ingangsdatum: '0000-01-01' }, 'ingangsdatum is geen datum'],
    [{ ingangsdatum: '2014-12-31' }, 'ingangsdatum voor 2015'],
    [{ einddatum: '0027-08-31' }, 'einddatum voor 2015'],
    [{ ingangsdatum: '2027-03-01', einddatum: '2027-02-28' }, 'einddatum voor de ingangsdatum'],
    [{ omvang: { volume: 0 } }, 'volume is geen positief geheel getal'],
    [{ omvang: { volume: 1.5 } }, 'volume is geen positief geheel getal'],
    [{ omvang: { eenheid: 'uren' } }, 'eenheid staat niet in de lijst'],
    [{ omvang: { frequentie: 'wekelijks' } }, 'frequentie staat niet in de lijst'],
    [{ nietViaBerichtenverkeer: true }, 'reden niet via het berichtenverkeer ontbreekt'],
    [
      { nietViaBerichtenverkeer: true, redenNietViaBerichtenverkeer: '   ' },
      'reden niet via het berichtenverkeer ontbreekt',
    ],
    [
      {
        nietViaBerichtenverkeer: true,
        redenNietViaBerichtenverkeer: 'x'.repeat(REDEN_NIET_VIA_BERICHTENVERKEER_MAX + 1),
      },
      'reden niet via het berichtenverkeer te lang',
    ],
    [{ motivering: 'x'.repeat(MOTIVERING_MAX + 1) }, 'motivering te lang'],
  ])('%j: %s', (invoer, fout) => {
    expect(toets(invoer)).toEqual({ geldig: false, fout });
  });

  it('GC-218: een ingangsdatum met het jaartal 0027 of 2014 kan niet; de eerste dag van de Wmo 2015 wel', () => {
    const datums = (ingangsdatum: string) => toets({ ...VOLLEDIG, ingangsdatum });

    expect(datums('0027-01-04')).toEqual({ geldig: false, fout: 'ingangsdatum voor 2015' });
    expect(datums('2014-12-31')).toEqual({ geldig: false, fout: 'ingangsdatum voor 2015' });
    expect(datums('2015-01-01')).toMatchObject({ geldig: true, inhoud: { ingangsdatum: '2015-01-01' } });
  });

  it('R-031: de eenheid en de frequentie komen uit de lijsten van de standaard (B-056)', () => {
    for (const eenheid of ['minuut', 'uur', 'etmaal', 'dagdeel', 'stuks (output)', 'euro', 'stuks (inspanning)']) {
      expect(inhoudVan({ omvang: { eenheid } }).omvang.eenheid).toBe(eenheid);
    }
    for (const frequentie of ['per dag', 'per week', 'per maand', 'totaal']) {
      expect(inhoudVan({ omvang: { frequentie } }).omvang.frequentie).toBe(frequentie);
    }
    // Wat stap 8 als vrije tekst opsloeg en niet in de lijst staat, telt als niet ingevuld.
    expect([eenheidUitOpslag('uur'), eenheidUitOpslag('uren'), eenheidUitOpslag(null)]).toEqual(['uur', null, null]);
    expect([frequentieUitOpslag('per week'), frequentieUitOpslag('wekelijks')]).toEqual(['per week', null]);
  });

  it('R-031, GC-160: niet via het berichtenverkeer met een reden; zonder het vinkje telt een reden niet', () => {
    expect(
      inhoudVan({ ...VOLLEDIG, nietViaBerichtenverkeer: true, redenNietViaBerichtenverkeer: '  Synthetische reden. ' })
        .redenNietViaBerichtenverkeer,
    ).toBe('Synthetische reden.');
    expect(
      inhoudVan({ ...VOLLEDIG, nietViaBerichtenverkeer: false, redenNietViaBerichtenverkeer: 'Synthetische reden.' })
        .redenNietViaBerichtenverkeer,
    ).toBeNull();
    expect(
      inhoudVan({ ...VOLLEDIG, redenNietViaBerichtenverkeer: 'Synthetische reden.' }).redenNietViaBerichtenverkeer,
    ).toBeNull();
    // Een andere reden is een andere inhoud: dan komt er een nieuwe versie.
    const met = inhoudVan({
      ...VOLLEDIG,
      nietViaBerichtenverkeer: true,
      redenNietViaBerichtenverkeer: 'Synthetische reden.',
    });
    expect(zelfdeInhoud(met, inhoudVan(VOLLEDIG))).toBe(false);
    expect(zelfdeInhoud(met, { ...met })).toBe(true);
  });

  it('de einddatum op de ingangsdatum mag', () => {
    expect(toets({ ingangsdatum: '2027-03-01', einddatum: '2027-03-01' }).geldig).toBe(true);
  });

  it('R-088: een afwijzing heeft geen delen van een toekenning, en andersom', () => {
    const afwijzing = { gronden: ['eigen mogelijkheden'], steuntOpAfwijkendeGegevens: false };
    expect(toets({ uitkomst: 'afwijzen' })).toEqual({ geldig: false, fout: 'onbekende uitkomst' });
    expect(toets({ ...VOLLEDIG, afwijzing })).toEqual({
      geldig: false,
      fout: 'toekenning met gegevens van een afwijzing',
    });
    for (const deel of [
      { ingangsdatum: '2027-03-01' },
      { einddatum: '2027-08-31' },
      { omvang: { volume: 3 } },
      { omvang: { eenheid: 'uur' } },
      { omvang: { frequentie: 'per week' } },
      { nietViaBerichtenverkeer: true },
    ]) {
      expect(toets({ uitkomst: 'afwijzing', afwijzing, ...deel })).toEqual({
        geldig: false,
        fout: 'afwijzing met gegevens van een toekenning',
      });
    }
    // Lege velden mogen mee: het formulier stuurt ze als null.
    const inhoud = inhoudVan({ uitkomst: 'afwijzing', afwijzing, motivering: ' M ', ingangsdatum: null, omvang: {} });
    expect(inhoud).toMatchObject({ uitkomst: 'afwijzing', motivering: 'M', ingangsdatum: null });
    expect(ontbrekendeDelen(inhoud)).toEqual([]);
    expect(zelfdeInhoud(inhoud, inhoudVan({ motivering: 'M' }))).toBe(false);
  });

  it('zelfde inhoud: na opschonen gelijk', () => {
    expect(zelfdeInhoud(inhoudVan(VOLLEDIG), inhoudVan({ ...VOLLEDIG, motivering: ` ${VOLLEDIG.motivering} ` }))).toBe(
      true,
    );
    expect(zelfdeInhoud(inhoudVan(VOLLEDIG), inhoudVan({ ...VOLLEDIG, einddatum: '2027-09-30' }))).toBe(false);
  });
});

describe('R-029 de stand, afgeleid', () => {
  const basis = {
    toets: 'altijd',
    ingetrokken: false,
    vastgesteld: false,
    bekendgemaakt: false,
    aangeboden: false,
    uitkomst: null,
    opLaatsteVerslag: true,
    opHuidigeInrichting: true,
    productBeeindigd: false,
    opHuidigAanbod: true,
    nietBehandelenVoorbij: false,
    aangevuld: false,
  } as const;
  const anderAanbod = { ...basis, aangeboden: true, opHuidigAanbod: false } as const;
  const nieuwVerslag = { ...basis, aangeboden: true, opLaatsteVerslag: false } as const;
  const gestopt = { ...basis, aangeboden: true, productBeeindigd: true } as const;
  const andereInrichting = { ...basis, aangeboden: true, opHuidigeInrichting: false } as const;

  it.each([
    ['opgeslagen, niet aangeboden', basis, 'concept'],
    ['GC-144: aangeboden in Vlietdorp', { ...basis, aangeboden: true }, 'wacht op toets'],
    ['GC-145: aangeboden in Heuvelstad', { ...basis, toets: 'nooit', aangeboden: true }, 'wacht op vaststellen'],
    ['GC-148: teruggestuurd', { ...basis, aangeboden: true, uitkomst: 'teruggestuurd' }, 'teruggestuurd'],
    ['GC-144: goedgekeurd', { ...basis, aangeboden: true, uitkomst: 'goedgekeurd' }, 'wacht op vaststellen'],
    ['bekendgemaakt', { ...basis, aangeboden: true, uitkomst: 'goedgekeurd', bekendgemaakt: true }, 'bekendgemaakt'],
    [
      'GC-152: vastgesteld voor de post',
      { ...basis, aangeboden: true, uitkomst: 'goedgekeurd', vastgesteld: true },
      'vastgesteld, nog te versturen',
    ],
    ['GC-195: aangeboden, daarna een nieuw verslag', nieuwVerslag, 'aanbieding vervallen'],
    [
      'GC-192: goedgekeurd, daarna een nieuw verslag',
      { ...nieuwVerslag, uitkomst: 'goedgekeurd' },
      'aanbieding vervallen',
    ],
    ['GC-193: zonder toets, daarna een nieuw verslag', { ...nieuwVerslag, toets: 'nooit' }, 'aanbieding vervallen'],
    ['teruggestuurd blijft teruggestuurd', { ...nieuwVerslag, uitkomst: 'teruggestuurd' }, 'teruggestuurd'],
    ['niet aangeboden blijft concept', { ...nieuwVerslag, aangeboden: false }, 'concept'],
    ['vastgesteld blijft vastgesteld', { ...nieuwVerslag, vastgesteld: true }, 'vastgesteld, nog te versturen'],
    ['bekendgemaakt blijft bekendgemaakt', { ...nieuwVerslag, bekendgemaakt: true }, 'bekendgemaakt'],
    ['GC-213: aangeboden, daarna een andere inrichting', andereInrichting, 'aanbieding vervallen'],
    [
      'GC-212: goedgekeurd, daarna een andere inrichting',
      { ...andereInrichting, uitkomst: 'goedgekeurd' },
      'aanbieding vervallen',
    ],
    [
      'teruggestuurd, daarna een andere inrichting',
      { ...andereInrichting, uitkomst: 'teruggestuurd' },
      'teruggestuurd',
    ],
    [
      'een andere inrichting na het vaststellen',
      { ...andereInrichting, vastgesteld: true },
      'vastgesteld, nog te versturen',
    ],
    ['GC-248: goedgekeurd, daarna stopt het product', { ...gestopt, uitkomst: 'goedgekeurd' }, 'aanbieding vervallen'],
    ['zonder toets, daarna stopt het product', { ...gestopt, toets: 'nooit' }, 'aanbieding vervallen'],
    ['teruggestuurd, daarna stopt het product', { ...gestopt, uitkomst: 'teruggestuurd' }, 'teruggestuurd'],
    ['een gestopt product in een concept', { ...gestopt, aangeboden: false }, 'concept'],
    ['een product stopt na het vaststellen', { ...gestopt, vastgesteld: true }, 'vastgesteld, nog te versturen'],
    ['een product stopt na het bekendmaken', { ...gestopt, bekendgemaakt: true }, 'bekendgemaakt'],
    ['goedgekeurd, daarna een andere aanbieder', { ...anderAanbod, uitkomst: 'goedgekeurd' }, 'aanbieding vervallen'],
    ['zonder toets, daarna een andere aanbieder', { ...anderAanbod, toets: 'nooit' }, 'aanbieding vervallen'],
    ['teruggestuurd, daarna een andere aanbieder', { ...anderAanbod, uitkomst: 'teruggestuurd' }, 'teruggestuurd'],
    ['een andere aanbieder na het vaststellen', { ...anderAanbod, vastgesteld: true }, 'vastgesteld, nog te versturen'],
    [
      'GC-203: ingetrokken, wat er ook al lag',
      { ...nieuwVerslag, ingetrokken: true, uitkomst: 'teruggestuurd' },
      'ingetrokken',
    ],
  ] as const)('%s: %j is %s', (_naam, verloop, stand) => {
    expect(standVan(verloop)).toBe(stand);
  });

  it.each([
    ['niets veranderde', {}, null],
    [
      'alles veranderde',
      { opLaatsteVerslag: false, productBeeindigd: true, opHuidigeInrichting: false },
      'verslag veranderd',
    ],
    ['het product en de inrichting', { productBeeindigd: true, opHuidigeInrichting: false }, 'product beëindigd'],
    ['alleen de inrichting', { opHuidigeInrichting: false }, 'inrichting veranderd'],
  ] as const)('waarom een aanbieding vervalt: %s', (_naam, anders, reden) => {
    expect(redenVervallen({ ...basis, ...anders })).toBe(reden);
  });

  it.each([
    ['dezelfde versie', 1, 1, true],
    ['een nieuwere versie', 1, 2, false],
    ['zonder verslag aangeboden en nog steeds zonder', 0, undefined, true],
    ['zonder verslag aangeboden, daarna het eerste', 0, 1, false],
    ['van vóór migratie 0054, met een verslag', null, 1, false],
    ['van vóór migratie 0054, zonder verslag', null, undefined, false],
  ])('een aanbieding geldt voor één versie van het verslag: %s', (_naam, aangebodenOp, laatste, geldt) => {
    expect(isOpLaatsteVerslag(aangebodenOp, laatste)).toBe(geldt);
  });

  it.each([
    ['dezelfde inrichting', {}, true],
    ['een andere toets', { toets: 'nooit' }, false],
    ['een andere functie', { functie: 'afdelingshoofd' }, false],
    ['een ander mandaatbesluit', { mandaatbesluit: 'Mandaatbesluit 2027 (synthetisch)' }, false],
    ['een mandaatbesluit dat er niet meer is', { mandaatbesluit: null }, false],
  ] as const)('een aanbieding geldt voor de inrichting van toen: %s', (_naam, anders, geldt) => {
    const toen = {
      toets: 'altijd',
      functie: 'teammanager',
      mandaatbesluit: 'Mandaatbesluit 2026 (synthetisch)',
    } as const;
    expect(isOpHuidigeInrichting(toen, { ...toen, ...anders })).toBe(geldt);
    // Van vóór migratie 0066: niet bekend wat er gold, dus er verandert niets.
    expect(isOpHuidigeInrichting(null, { ...toen, ...anders })).toBe(true);
  });

  it.each([
    ['de laatste versie', 2, 2, true],
    ['een oudere versie', 1, 2, false],
    ['geen verslag, en er is er geen', null, undefined, true],
    ['geen verslag, terwijl er een is', null, 1, false],
    ['een versie, terwijl er geen is', 1, undefined, false],
    ['niets meegestuurd, met een verslag', undefined, 1, false],
    ['niets meegestuurd, zonder verslag', undefined, undefined, false],
  ])('wat er op het scherm stond: %s', (_naam, gezien, laatste, goed) => {
    expect(zagLaatsteVerslag(gezien, laatste)).toBe(goed);
  });

  it('wie een versie opsloeg of aanbood, toetst haar niet (GC-147)', () => {
    expect(isEigenZaak('C-15', ['C-15'])).toBe(true);
    expect(isEigenZaak('T-1', ['C-15', 'C-16'])).toBe(false);
  });
});

describe('R-028 de vaste blokken', () => {
  const gegevens = {
    aanvraagdatum: kalenderdatum('2027-02-08'),
    voorziening: { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' },
    gemeente: 'Vlietdorp',
    functie: 'teammanager Wmo',
    mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
    verslag: { versie: 1, verstrektOp: '2027-02-01T09:00:00.000Z' },
    besluit: { uitkomst: 'toekenning', afwijzing: null },
  } as const;

  it('de aanvraag, het voorschrift, de rechtsmiddelen, namens wie en het verslag', () => {
    expect(vasteBlokken(gegevens)).toEqual({
      sjabloonversie: '2026-12',
      aanvraagdatum: '2027-02-08',
      voorziening: gegevens.voorziening,
      uitkomst: 'toekenning in natura',
      wettelijkVoorschrift: 'Wmo 2015, art. 2.3.5',
      rechtsmiddelen:
        'U kunt binnen zes weken na de dag waarop dit besluit is bekendgemaakt bezwaar maken bij het college van burgemeester en wethouders van Vlietdorp (Awb, art. 6:7 en 3:45).',
      namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager Wmo',
      mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
      verslag: { versie: 1, verstrektOp: '2027-02-01T09:00:00.000Z' },
    });
  });

  it('R-088: zonder concept stelt het systeem geen uitkomst voor; bij een afwijzing telt het artikel van de grond', () => {
    expect(vasteBlokken({ ...gegevens, besluit: null })).toMatchObject({
      uitkomst: null,
      wettelijkVoorschrift: 'Wmo 2015, art. 2.3.5',
    });
    const besluit = inhoudVan({
      uitkomst: 'afwijzing',
      afwijzing: { gronden: ['andere wet', 'eigen mogelijkheden'] },
    });
    expect(vasteBlokken({ ...gegevens, besluit })).toMatchObject({
      sjabloonversie: 'afwijzing 2026-12',
      uitkomst: 'afwijzing',
      wettelijkVoorschrift: 'Wmo 2015, art. 2.3.5 lid 3 en art. 2.3.5 lid 6',
    });
  });

  it('zonder functie geen ondertekening; zonder verslag vervalt het blok', () => {
    expect(vasteBlokken({ ...gegevens, functie: null, verslag: null })).toMatchObject({ namens: null, verslag: null });
  });

  it('geen naam van een medewerker (R-030)', () => {
    expect(JSON.stringify(vasteBlokken(gegevens))).not.toMatch(/Tara|Fatima|C-15/);
  });
});
