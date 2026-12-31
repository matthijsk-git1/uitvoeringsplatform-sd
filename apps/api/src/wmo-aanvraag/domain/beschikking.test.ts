import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Afwijzing } from './afwijzing.js';
import {
  AFWIJZINGSTEKST_VELDEN,
  bepaalBezwaartermijn,
  BESCHIKKINGTEKST_VELDEN,
  type Beschikkingtekst,
  ontbreektVoorVaststellen,
  redenNietVaststellen,
  stelBeschikkingOp,
} from './beschikking.js';
import { type Conceptinhoud, vasteBlokken } from './conceptbeschikking.js';

// R-030 Vaststellen en bekendmaken; concept-cases GC-146, GC-151 en GC-156 (GC-154 in beslistermijn.test.ts)
// (docs/context/wmo-aanvraag/golden-cases/). Synthetische gegevens.

const INHOUD: Conceptinhoud = {
  uitkomst: 'toekenning',
  afwijzing: null,
  motivering: 'Uit het onderzoek blijkt dat hulp bij het huishouden nodig is.',
  ingangsdatum: kalenderdatum('2027-03-01'),
  einddatum: kalenderdatum('2027-08-31'),
  omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
  redenNietViaBerichtenverkeer: null,
};

const vast = (
  functie: string | null = 'teammanager Wmo',
  mandaatbesluit: string | null = 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
  besluit: Conceptinhoud = INHOUD,
) =>
  vasteBlokken({
    aanvraagdatum: kalenderdatum('2027-02-08'),
    voorziening: { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' },
    gemeente: 'Vlietdorp',
    functie,
    mandaatbesluit,
    verslag: { versie: 1, verstrektOp: '2027-02-01T09:00:00.000Z' },
    besluit,
  });

/** De sjabloonversie, met een kort getal over de rest van de tekst. */
function controlegetal(beschikking: Beschikkingtekst | undefined): [string, string] {
  const { sjabloonversie = '', ...tekst } = beschikking ?? {};
  const getal = createHash('sha256').update(JSON.stringify(Object.entries(tekst).sort()));
  return [sjabloonversie, getal.digest('hex').slice(0, 16)];
}

describe('R-030 de laatste dag van de bezwaartermijn [A] (B-007 art. 6:7 en 6:8 lid 1; B-006 art. 1)', () => {
  it('bekendgemaakt op maandag 2027-02-15; zes weken later is tweede paasdag, dus dinsdag 2027-03-30 (GC-151)', () => {
    const termijn = bepaalBezwaartermijn(kalenderdatum('2027-02-15'));
    expect(termijn.zesWekenNaBekendmaken).toBe('2027-03-29');
    expect(termijn.laatsteDag).toBe('2027-03-30');
    expect(termijn.verschuiving).toEqual({ van: '2027-03-29', reden: { soort: 'feestdag', naam: 'Tweede Paasdag' } });
    expect(termijn.bronnen).toEqual(['B-007', 'B-006']);
  });

  it('zonder verschuiving: bekendgemaakt op dinsdag 2027-02-16, laatste dag dinsdag 2027-03-30', () => {
    const termijn = bepaalBezwaartermijn(kalenderdatum('2027-02-16'));
    expect(termijn.laatsteDag).toBe('2027-03-30');
    expect(termijn.verschuiving).toBeNull();
    expect(termijn.bronnen).toEqual(['B-007']);
  });

  it('valt de laatste dag in het weekend, dan de maandag erna', () => {
    // 2027-02-20 is een zaterdag; 42 dagen later is zaterdag 2027-04-03.
    expect(bepaalBezwaartermijn(kalenderdatum('2027-02-20')).laatsteDag).toBe('2027-04-05');
  });

  it('buiten de feestdagentabel een fout: er wordt geen datum gegokt (ADR-0015)', () => {
    expect(() => bepaalBezwaartermijn(kalenderdatum('2028-12-20'))).toThrow(/feestdagentabel/);
  });
});

describe('R-030 punt 2 en 3: wanneer vaststellen kan', () => {
  it('alleen in de stand `wacht op vaststellen`; anders de reden (GC-144, GC-145)', () => {
    expect(redenNietVaststellen('wacht op vaststellen')).toBeNull();
    expect(redenNietVaststellen('wacht op toets')).toBe('toets ontbreekt');
    expect(redenNietVaststellen('teruggestuurd')).toBe('teruggestuurd');
    expect(redenNietVaststellen('aanbieding vervallen')).toBe('aanbieding vervallen');
    expect(redenNietVaststellen('concept')).toBe('niet aangeboden');
    expect(redenNietVaststellen(null)).toBe('niet aangeboden');
  });

  it('wat ontbreekt, ook de functie en het mandaatbesluit uit de configuratie (GC-146)', () => {
    expect(ontbreektVoorVaststellen(INHOUD, { functie: 'teammanager Wmo', mandaatbesluit: 'M' })).toEqual([]);
    expect(ontbreektVoorVaststellen({ ...INHOUD, motivering: null }, { functie: null, mandaatbesluit: null })).toEqual([
      'motivering',
      'functie',
      'mandaatbesluit',
    ]);
  });
});

describe('R-030 de beschikking als momentopname', () => {
  it('GC-151, GC-155: de aanvraag, de voorziening, de motivering, de rechtsmiddelen, namens wie en de dagtekening', () => {
    const tekst = stelBeschikkingOp(vast(), INHOUD, kalenderdatum('2027-02-15'));
    expect(tekst).toEqual({
      sjabloonversie: '2026-12',
      dagtekening: '2027-02-15',
      aanvraagdatum: '2027-02-08',
      voorziening: { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' },
      uitkomst: 'toekenning in natura',
      besluit:
        'Op uw aanvraag van 8 februari 2027 kennen wij u hulp bij het huishouden toe, in natura: 3 uur per week, ' +
        'van 1 maart 2027 tot en met 31 augustus 2027.',
      ingangsdatum: '2027-03-01',
      einddatum: '2027-08-31',
      omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
      motivering: 'Uit het onderzoek blijkt dat hulp bij het huishouden nodig is.',
      wettelijkVoorschrift: 'Wmo 2015, art. 2.3.5',
      rechtsmiddelen:
        'U kunt binnen zes weken na de dag waarop dit besluit is bekendgemaakt bezwaar maken bij het college van ' +
        'burgemeester en wethouders van Vlietdorp (Awb, art. 6:7 en 3:45).',
      namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager Wmo',
      mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
      verslag: { versie: 1, verstrektOp: '2027-02-01T09:00:00.000Z' },
    });
  });

  // Uit een oude beschikking is met de sjabloonversie terug te vinden welke vaste tekst toen gold (AUD-073). Faalt deze test, dan is de
  // tekst veranderd: geef SJABLOONVERSIE een nieuwe waarde en zet het nieuwe getal hier.
  it('de vaste tekst verandert niet zonder een nieuwe sjabloonversie', () => {
    expect(controlegetal(stelBeschikkingOp(vast(), INHOUD, kalenderdatum('2027-02-15')))).toEqual([
      '2026-12',
      '954cf25a952db94e',
    ]);
  });

  it('de ondertekening noemt de functie en het college; er is geen veld voor een medewerker (GC-156)', () => {
    const tekst = stelBeschikkingOp(vast(), INHOUD, kalenderdatum('2027-02-15'));
    expect(tekst?.namens).toBe('namens het college van burgemeester en wethouders van Vlietdorp, teammanager Wmo');
    expect(Object.keys(tekst ?? {}).sort()).toEqual([...BESCHIKKINGTEKST_VELDEN].sort());
  });

  it('zonder een verplicht deel of zonder ondertekening is er geen beschikking (GC-146)', () => {
    expect(stelBeschikkingOp(vast(), { ...INHOUD, motivering: null }, kalenderdatum('2027-02-15'))).toBeUndefined();
    expect(
      stelBeschikkingOp(
        vast(),
        { ...INHOUD, omvang: { ...INHOUD.omvang, eenheid: null } },
        kalenderdatum('2027-02-15'),
      ),
    ).toBeUndefined();
    expect(stelBeschikkingOp(vast(null), INHOUD, kalenderdatum('2027-02-15'))).toBeUndefined();
    expect(stelBeschikkingOp(vast('teammanager Wmo', null), INHOUD, kalenderdatum('2027-02-15'))).toBeUndefined();
  });
});

describe('R-088 de afwijzing als momentopname', () => {
  const afwijzing: Afwijzing = {
    gronden: ['eigen mogelijkheden', 'werkt niet mee'],
    gevraagd: 'Een afspraak voor een medisch onderzoek.',
    gevraagdOp: [kalenderdatum('2027-02-09'), kalenderdatum('2027-02-12')],
    steuntOpAfwijkendeGegevens: false,
    opvang: false,
  };
  const inhoud: Conceptinhoud = {
    uitkomst: 'afwijzing',
    afwijzing,
    motivering: 'Synthetische motivering van de afwijzing.',
    ingangsdatum: null,
    einddatum: null,
    omvang: { volume: null, eenheid: null, frequentie: null },
    redenNietViaBerichtenverkeer: null,
  };
  const dag = kalenderdatum('2027-02-18');
  const vastBijAfwijzing = vast(undefined, undefined, inhoud);

  it('elke grond met haar artikel, de motivering en de rechtsmiddelen; geen datum, omvang of aanbieder', () => {
    const tekst = stelBeschikkingOp(vastBijAfwijzing, inhoud, dag);
    expect(tekst).toMatchObject({
      sjabloonversie: 'afwijzing 2026-12',
      uitkomst: 'afwijzing',
      besluit: 'Wij wijzen uw aanvraag van 8 februari 2027 voor hulp bij het huishouden af.',
      wettelijkVoorschrift: 'Wmo 2015, art. 2.3.5 lid 3 en art. 2.3.8 lid 3',
      gronden: [
        { grond: 'eigen mogelijkheden', artikel: 'art. 2.3.5 lid 3' },
        { grond: 'werkt niet mee', artikel: 'art. 2.3.8 lid 3' },
      ],
      gevraagd: 'Een afspraak voor een medisch onderzoek.',
    });
    expect(Object.keys(tekst ?? {}).sort()).toEqual([...AFWIJZINGSTEKST_VELDEN].sort());
  });

  it('de vaste tekst verandert niet zonder een nieuwe sjabloonversie', () => {
    expect(controlegetal(stelBeschikkingOp(vastBijAfwijzing, inhoud, dag))).toEqual([
      'afwijzing 2026-12',
      'dbcc81902c8abdff',
    ]);
  });

  it('zonder een verplicht deel is er geen beschikking', () => {
    for (const anders of [
      { motivering: null },
      { afwijzing: { ...afwijzing, gronden: [] } },
      { afwijzing: { ...afwijzing, gevraagdOp: [] } },
      { afwijzing: { ...afwijzing, steuntOpAfwijkendeGegevens: null } },
    ]) {
      expect(stelBeschikkingOp(vastBijAfwijzing, { ...inhoud, ...anders }, dag)).toBeUndefined();
    }
  });
});
