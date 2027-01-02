import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { AFWIJZINGSGRONDEN } from '../../afwijzen/domain/gronden.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  type Besluitinhoud,
  JEUGDBESLUIT_VELDEN,
  kanaalVoor,
  LEGE_BESLUITINHOUD,
  maakBekend,
  laatsteDagVoorBezwaar,
  MOTIVERING_MAX,
  ontbreektInBesluit,
  redenNietVaststellen,
  redenNietVaststellenNaVerwijzing,
  standVanBesluit,
  toetsTerugstuurreden,
  stelBesluitOp,
  toetsBesluitinvoer,
  toetsVerzenddag,
  VASTGESTELD_NIET_BEHANDELEN_VELDEN,
  VASTGESTELD_NA_VERWIJZING_VELDEN,
  VASTGESTELDE_AFWIJZING_VELDEN,
  vasteTekst,
} from './besluit.js';

// R-043 Het besluit (docs/context/jeugd/regels.md), met de concept-cases V-J10, V-J13 en V-J14. Synthetische inhoud.
const AANBIEDERS = ['aanbieder-a', 'aanbieder-b'];
const FEITEN = {
  aanbieders: AANBIEDERS,
  aanvraagdatum: kalenderdatum('2027-02-08'),
  vandaag: kalenderdatum('2027-03-08'),
  artikelVerordening: null,
};
const VOL = {
  aanbieder: 'aanbieder-a',
  motivering: 'Kai krijgt hulp MERKWOORD',
  ingangsdatum: '2027-04-01',
  einddatum: '2027-09-30',
  omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
};
const ARTIKEL_VERORDENING = 'Verordening jeugdhulp Vlietdorp 2027 (synthetisch), art. 5';
const AFWIJZING = {
  uitkomst: 'afwijzing',
  aanbieder: '',
  motivering: 'Het gezin lost het zelf op MERKWOORD',
  ingangsdatum: '',
  einddatum: '',
  omvang: {},
  afwijzing: {
    gronden: ['eigen mogelijkheden', 'werkt niet mee'],
    gevraagd: 'Een gesprek met Kai',
    gevraagdOp: ['2027-02-15'],
    steuntOpAfwijkendeGegevens: false,
  },
};
const vol = (): Besluitinhoud => {
  const toets = toetsBesluitinvoer(VOL, FEITEN);
  if (!toets.geldig) throw new Error(toets.fout);
  return toets.inhoud;
};
const fout = (anders: object) => {
  const toets = toetsBesluitinvoer({ ...VOL, ...anders }, FEITEN);
  return toets.geldig ? null : toets.fout;
};

describe('de invoer van het concept', () => {
  it('leeg mag, en dan ontbreekt alles in de volgorde van het scherm', () => {
    const leeg = toetsBesluitinvoer(
      { aanbieder: ' ', motivering: '', ingangsdatum: '', einddatum: '', omvang: {} },
      FEITEN,
    );
    expect(leeg).toEqual({ geldig: true, inhoud: LEGE_BESLUITINHOUD });
    expect(ontbreektInBesluit(LEGE_BESLUITINHOUD)).toEqual([
      'aanbieder',
      'ingangsdatum',
      'einddatum',
      'omvang',
      'motivering',
    ]);
    expect(ontbreektInBesluit(vol())).toEqual([]);
    expect(ontbreektInBesluit({ ...vol(), omvang: { volume: 2, eenheid: 'uur', frequentie: null } })).toEqual([
      'omvang',
    ]);
  });

  it.each([
    [{ aanbieder: 'aanbieder-c' }, 'onbekende aanbieder'],
    [{ motivering: 'x'.repeat(MOTIVERING_MAX + 1) }, 'motivering te lang'],
    [{ ingangsdatum: '2027-02-30' }, 'ingangsdatum is geen datum'],
    [{ einddatum: 'morgen' }, 'einddatum is geen datum'],
    [{ ingangsdatum: '0000-01-01' }, 'ingangsdatum is geen datum'],
    [{ ingangsdatum: '', einddatum: '0027-09-30' }, 'einddatum voor 2015'],
    [{ einddatum: '2027-03-31' }, 'einddatum voor de ingangsdatum'],
    [{ omvang: { volume: 0 } }, 'volume is geen positief geheel getal'],
    [{ omvang: { volume: 1.5 } }, 'volume is geen positief geheel getal'],
    [{ omvang: { volume: 10_000 } }, 'volume is geen positief geheel getal'],
    [{ omvang: { eenheid: 'behandeling' } }, 'eenheid staat niet in de lijst'],
    [{ omvang: { frequentie: 'per jaar' } }, 'frequentie staat niet in de lijst'],
  ])('%j geeft "%s"', (anders, verwacht) => {
    expect(fout(anders)).toBe(verwacht);
  });
});

it('GC-219: een ingangsdatum met het jaartal 0027 of 2014 kan niet; de eerste dag van de Jeugdwet wel', () => {
  expect(fout({ ingangsdatum: '0027-01-04' })).toBe('ingangsdatum voor 2015');
  expect(fout({ ingangsdatum: '2014-12-31' })).toBe('ingangsdatum voor 2015');
  expect(fout({ ingangsdatum: '2015-01-01' })).toBeNull();
});

describe('de invoer na een verwijzing (R-114)', () => {
  const na = (anders: object, gezagsdragers: readonly string[] = ['p-olga', 'p-pim']) => {
    const toets = toetsBesluitinvoer({ ...VOL, ...anders }, { ...FEITEN, gezagsdragers });
    return toets.geldig ? toets.inhoud.gezagsdrager : toets.fout;
  };

  it('kiest alleen uit de ouders met gezag, en mag leeg blijven', () => {
    expect(na({})).toBeNull();
    expect(na({ gezagsdrager: '' })).toBeNull();
    expect(na({ gezagsdrager: 'p-pim' })).toBe('p-pim');
    expect(na({ gezagsdrager: 'p-ander' })).toBe('onbekende gezagsdrager');
    expect(fout({ gezagsdrager: 'p-olga' })).toBe('onbekende gezagsdrager');
  });

  it('alleen toekennen', () => {
    expect(na({ uitkomst: 'toekenning' })).toBeNull();
    for (const uitkomst of ['afwijzing', 'niet behandelen']) {
      expect(na({ uitkomst })).toBe('na een verwijzing alleen toekennen');
    }
  });
});

describe('de stand', () => {
  const NIETS = {
    versie: 0,
    aangeboden: false,
    teruggestuurd: false,
    vastgesteld: false,
    bekendgemaakt: false,
    ingetrokken: false,
    einde: null,
  };

  it.each([
    [{}, 'geen concept'],
    [{ versie: 2 }, 'concept'],
    [{ versie: 2, aangeboden: true }, 'wacht op vaststellen'],
    [{ versie: 2, aangeboden: true, teruggestuurd: true }, 'teruggestuurd'],
    // De gemeente wijzigde daarna ook nog wie er ondertekent: teruggestuurd blijft teruggestuurd.
    [{ versie: 2, teruggestuurd: true }, 'teruggestuurd'],
    [{ versie: 2, aangeboden: true, vastgesteld: true }, 'vastgesteld, nog te versturen'],
    [{ versie: 2, aangeboden: true, vastgesteld: true, bekendgemaakt: true }, 'bekendgemaakt'],
    // R-049: ingetrokken gaat voor elk concept, ook als het al was aangeboden.
    [{ ingetrokken: true }, 'ingetrokken'],
    [{ versie: 2, aangeboden: true, ingetrokken: true }, 'ingetrokken'],
    // R-095 en R-096: ook als het besluit al was aangeboden.
    [{ einde: 'doorgestuurd' }, 'doorgestuurd'],
    [{ versie: 2, aangeboden: true, einde: 'gesloten' }, 'gesloten'],
    [{ versie: 2, aangeboden: true, teruggestuurd: true, ingetrokken: true }, 'ingetrokken'],
  ] as const)('%j is "%s"', (verloop, stand) => {
    expect(standVanBesluit({ ...NIETS, ...verloop })).toBe(stand);
  });
});

describe('de reden van terugsturen', () => {
  it('is verplicht en hoogstens 2000 tekens, zonder witruimte eromheen', () => {
    expect(toetsTerugstuurreden('  Leg uit waarom.\n')).toEqual({ geldig: true, reden: 'Leg uit waarom.' });
    expect(toetsTerugstuurreden(' \n ')).toEqual({ geldig: false, fout: 'reden ontbreekt' });
    expect(toetsTerugstuurreden('x'.repeat(2000))).toMatchObject({ geldig: true });
    expect(toetsTerugstuurreden('x'.repeat(2001))).toEqual({ geldig: false, fout: 'reden te lang' });
  });
});

describe('hoe het besluit de ouder bereikt', () => {
  it.each([
    [true, 11, 'portaal'],
    // Het portaal is dicht voor de ouder zodra het kind twaalf is (R-039); instemming helpt dan niet.
    [true, 12, 'post'],
    [true, 17, 'post'],
    [false, 11, 'post'],
    [false, 12, 'post'],
    // Zonder geboortedatum weten we niet of de ouder het bericht kan openen.
    [true, null, 'post'],
  ] as const)('instemming %s en leeftijd %s: %s', (instemming, leeftijd, kanaal) => {
    expect(kanaalVoor({ instemming, leeftijd })).toBe(kanaal);
  });
});

describe('wat vaststellen tegenhoudt', () => {
  const GOED = {
    eigenZaak: false,
    ondertekend: true,
    bevoegdheid: 'bevoegd',
    andereOuder: null,
    woonplaats: null,
  } as const;

  it('niets: dan kan het', () => {
    expect(redenNietVaststellen(GOED)).toBeNull();
  });

  it.each([
    [{ eigenZaak: true }, 'eigen zaak'],
    [{ ondertekend: false }, 'gemeente niet ingesteld'],
    [{ bevoegdheid: 'niet bevoegd' }, 'aanvrager niet bevoegd'],
    [{ bevoegdheid: 'bron niet bereikbaar' }, 'gezagsbron niet bereikbaar'],
    [{ andereOuder: 'bezwaar van de andere ouder' }, 'bezwaar van de andere ouder'],
    [{ andereOuder: 'andere ouder niet vastgelegd' }, 'andere ouder niet vastgelegd'],
    [{ woonplaats: 'woonplaats niet vastgelegd' }, 'woonplaats niet vastgelegd'],
  ] as const)('%j geeft "%s"', (anders, reden) => {
    expect(redenNietVaststellen({ ...GOED, ...anders })).toBe(reden);
  });

  it('de eigen zaak gaat voor: dan staat er niets over de ouders in het antwoord', () => {
    expect(redenNietVaststellen({ ...GOED, eigenZaak: true, bevoegdheid: 'niet bevoegd' })).toBe('eigen zaak');
  });

  // R-114: na een verwijzing is er geen aanvrager; wie het gezag heeft, moet vaststaan.
  it.each([
    [{}, null],
    [{ eigenZaak: true, gezag: 'gezag niet vastgesteld' }, 'eigen zaak'],
    [{ ondertekend: false }, 'gemeente niet ingesteld'],
    [{ toets: 'geen geldige verwijzing', woonplaats: 'woonplaats niet vastgelegd' }, 'geen geldige verwijzing'],
    [{ woonplaats: 'woonplaats in een andere gemeente' }, 'woonplaats in een andere gemeente'],
    [{ gezag: 'blokkade bij een ouder' }, 'blokkade bij een ouder'],
  ] as const)('na een verwijzing: %j geeft "%s"', (anders, reden) => {
    const goed = { eigenZaak: false, ondertekend: true, toets: null, woonplaats: null, gezag: null } as const;
    expect(redenNietVaststellenNaVerwijzing({ ...goed, ...anders })).toBe(reden);
  });
});

describe('de laatste dag voor bezwaar', () => {
  it.each([
    // V-J14: maandag 2027-03-15 plus 42 dagen is een gewone maandag.
    ['2027-03-15', '2027-04-26'],
    // 42 dagen later is tweede paasdag 2027-03-29: dan de dinsdag (B-006).
    ['2027-02-15', '2027-03-30'],
  ])('bekendgemaakt op %s: tot en met %s', (dagtekening, laatste) => {
    expect(laatsteDagVoorBezwaar(kalenderdatum(dagtekening))).toBe(laatste);
  });
});

describe('de tekst van het besluit', () => {
  const vast = (anders: object = {}) =>
    vasteTekst({
      gemeente: 'Vlietdorp',
      functie: 'teammanager',
      mandaatbesluit: 'Mandaatbesluit 2027 (synthetisch)',
      ...anders,
    });
  const aanvraag = {
    datumVanOntvangst: kalenderdatum('2027-02-08'),
    voorziening: 'ambulante jeugdhulp',
    kind: 'Kai Synthetisch',
    aanbieder: 'Aanbieder Vlietdorp (synthetisch)',
    artikelVerordening: null,
  };

  it('noemt wat, voor wie, door wie, hoe lang, waarom, de wet, bezwaar en namens wie', () => {
    const dag = kalenderdatum('2027-03-15');
    const vastgesteld = stelBesluitOp(vast(), aanvraag, vol(), dag);
    // De laatste dag voor bezwaar volgt pas uit de dag van bekendmaken.
    expect(vastgesteld).toBeDefined();
    expect(vastgesteld).not.toHaveProperty('bezwaarTot');
    const besluit = vastgesteld && maakBekend(vastgesteld, dag);
    expect(besluit).toEqual({
      sjabloonversie: '2026-12',
      dagtekening: '2027-03-15',
      aanvraagdatum: '2027-02-08',
      voorziening: 'ambulante jeugdhulp',
      kind: 'Kai Synthetisch',
      aanbieder: 'Aanbieder Vlietdorp (synthetisch)',
      besluit:
        'Op uw aanvraag van 8 februari 2027 kennen wij ambulante jeugdhulp toe voor Kai Synthetisch, in natura: ' +
        '2 uur per week, van 1 april 2027 tot en met 30 september 2027, door Aanbieder Vlietdorp (synthetisch).',
      ingangsdatum: '2027-04-01',
      einddatum: '2027-09-30',
      omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
      motivering: 'Kai krijgt hulp MERKWOORD',
      wettelijkVoorschrift: 'Jeugdwet, art. 2.3',
      rechtsmiddelen:
        'U kunt binnen zes weken na de dag waarop dit besluit is bekendgemaakt bezwaar maken bij het college van ' +
        'burgemeester en wethouders van Vlietdorp (Awb, art. 6:7 en 3:45).',
      bezwaarTot: '2027-04-26',
      namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager',
      mandaatbesluit: 'Mandaatbesluit 2027 (synthetisch)',
    });
    expect(Object.keys(besluit ?? {}).sort()).toEqual([...JEUGDBESLUIT_VELDEN].sort());
  });

  // Uit een oud besluit is met de sjabloonversie terug te vinden welke vaste tekst toen gold (AUD-073). Faalt deze test, dan is de tekst
  // veranderd: geef SJABLOONVERSIE een nieuwe waarde en zet die er hier bij. Een bestaande regel verandert nooit.
  it('verandert niet zonder een nieuwe sjabloonversie', () => {
    const vastgelegd: Record<string, string> = { '2026-12': '521f56215896dba8' };
    const { sjabloonversie = '', ...tekst } = stelBesluitOp(vast(), aanvraag, vol(), kalenderdatum('2027-03-15')) ?? {};
    const controlegetal = createHash('sha256')
      .update(JSON.stringify(Object.entries(tekst).sort()))
      .digest('hex')
      .slice(0, 16);
    expect(controlegetal).toBe(vastgelegd[sjabloonversie]);
  });

  it('niet behandelen (R-094): wat er ontbreekt, wanneer de gemeente erom vroeg, art. 4:5 en dat een nieuwe aanvraag kan', () => {
    const invoer = { ...AFWIJZING, uitkomst: 'niet behandelen', afwijzing: null };
    const toets = toetsBesluitinvoer(invoer, FEITEN);
    if (!toets.geldig) throw new Error(toets.fout);
    const { inhoud } = toets;
    expect(inhoud).toEqual({ ...LEGE_BESLUITINHOUD, uitkomst: 'niet behandelen', motivering: AFWIJZING.motivering });
    expect(ontbreektInBesluit(inhoud)).toEqual([]);
    expect(ontbreektInBesluit({ ...inhoud, motivering: null })).toEqual(['motivering']);
    for (const anders of [{ afwijzing: {} }, { aanbieder: 'aanbieder-a' }, { omvang: { volume: 1 } }]) {
      expect(fout({ ...invoer, ...anders })).toBe('niet behandelen met andere gegevens');
    }
    const over = { ...aanvraag, aanbieder: null };
    const waarom = {
      stukken: ['Verslag van school'],
      gevraagdOp: kalenderdatum('2027-02-15'),
      uiterlijk: kalenderdatum('2027-03-08'),
      bekendTotEnMet: kalenderdatum('2027-04-05'),
    };
    const dag = kalenderdatum('2027-03-10');
    const besluit = stelBesluitOp(vast({ concept: inhoud }), over, inhoud, dag, waarom);
    expect(Object.keys(besluit ?? {}).sort()).toEqual([...VASTGESTELD_NIET_BEHANDELEN_VELDEN].sort());
    expect(besluit).toMatchObject({
      sjabloonversie: 'niet behandelen 2026-12',
      uitkomst: 'niet behandelen',
      besluit:
        'Wij behandelen uw aanvraag van 8 februari 2027 om ambulante jeugdhulp voor Kai Synthetisch niet, omdat wij niet alles hebben wat ' +
        'daarvoor nodig is.',
      ontbreekt: ['Verslag van school'],
      gevraagdOp: '2027-02-15',
      uiterlijk: '2027-03-08',
      wettelijkVoorschrift: 'Algemene wet bestuursrecht, art. 4:5',
    });
    expect(stelBesluitOp(vast({ concept: inhoud }), over, inhoud, dag)).toBeUndefined();
  });

  describe('een afwijzing (R-093)', () => {
    const inhoud = (anders: object = {}): Besluitinhoud => {
      const toets = toetsBesluitinvoer(
        { ...AFWIJZING, ...anders },
        { ...FEITEN, artikelVerordening: ARTIKEL_VERORDENING },
      );
      if (!toets.geldig) throw new Error(toets.fout);
      return toets.inhoud;
    };
    const over = { ...aanvraag, aanbieder: null, artikelVerordening: ARTIKEL_VERORDENING };
    const steltOp = (wat: Besluitinhoud) =>
      stelBesluitOp(
        vasteTekst({
          gemeente: 'Vlietdorp',
          functie: 'teammanager',
          mandaatbesluit: 'Mandaatbesluit 2027 (synthetisch)',
          concept: wat,
          artikelVerordening: ARTIKEL_VERORDENING,
        }),
        over,
        wat,
        kalenderdatum('2027-03-10'),
      );

    it('noemt wat, voor wie, de gronden met hun artikel en wat er is gevraagd, en geen aanbieder of periode', () => {
      const besluit = steltOp(inhoud());
      expect(Object.keys(besluit ?? {}).sort()).toEqual([...VASTGESTELDE_AFWIJZING_VELDEN].sort());
      expect(besluit).toMatchObject({
        sjabloonversie: 'afwijzing 2026-12',
        uitkomst: 'afwijzing',
        besluit: 'Wij wijzen uw aanvraag van 8 februari 2027 om ambulante jeugdhulp voor Kai Synthetisch af.',
        gevraagd: 'Een gesprek met Kai',
        wettelijkVoorschrift: `Jeugdwet, art. 2.3 lid 1 en art. 8.1.2 lid 3; ${ARTIKEL_VERORDENING}`,
      });
    });

    it('is er niet zolang er iets ontbreekt', () => {
      expect(steltOp({ ...inhoud(), motivering: null })).toBeUndefined();
      const zonderGronden = inhoud({ afwijzing: {} });
      expect(ontbreektInBesluit(zonderGronden)).toEqual(['gronden', 'steuntOpAfwijkendeGegevens']);
      expect(steltOp(zonderGronden)).toBeUndefined();
    });

    it.each([
      [{ aanbieder: 'aanbieder-a' }, 'afwijzing met gegevens van een toekenning'],
      [{ omvang: { volume: 2 } }, 'afwijzing met gegevens van een toekenning'],
      [{ nietViaBerichtenverkeer: true }, 'afwijzing met gegevens van een toekenning'],
      [{ telefoonOuder: '0612345678' }, 'afwijzing met gegevens van een toekenning'],
      [{ uitkomst: 'misschien' }, 'onbekende uitkomst'],
      [{ uitkomst: 'toekenning' }, 'toekenning met gegevens van een afwijzing'],
      [{ motivering: 'x'.repeat(MOTIVERING_MAX + 1) }, 'motivering te lang'],
      // FEITEN heeft geen artikel uit de verordening.
      [{}, 'artikel verordening ontbreekt'],
    ])('%j geeft "%s"', (anders, verwacht) => {
      expect(toetsBesluitinvoer({ ...AFWIJZING, ...anders }, FEITEN)).toEqual({ geldig: false, fout: verwacht });
    });

    // Zoals bij een toekenning (AUD-073): een andere tekst vraagt een nieuwe SJABLOONVERSIE_AFWIJZING.
    it('verandert niet zonder een nieuwe sjabloonversie', () => {
      const vastgelegd: Record<string, string> = { 'afwijzing 2026-12': '97b9f1b51396f9d5' };
      const alle = inhoud({ afwijzing: { ...AFWIJZING.afwijzing, gronden: [...AFWIJZINGSGRONDEN] } });
      const { sjabloonversie = '', ...tekst } = steltOp(alle) ?? {};
      const getal = createHash('sha256').update(JSON.stringify(Object.entries(tekst).sort()));
      expect(getal.digest('hex').slice(0, 16)).toBe(vastgelegd[sjabloonversie]);
    });
  });

  it('per post later bekendgemaakt: dezelfde tekst en dagtekening, met de termijn vanaf die latere dag', () => {
    const vastgesteld = stelBesluitOp(vast(), aanvraag, vol(), kalenderdatum('2027-03-15'));
    if (vastgesteld === undefined) throw new Error('geen besluit');
    expect(maakBekend(vastgesteld, kalenderdatum('2027-03-17'))).toEqual({ ...vastgesteld, bezwaarTot: '2027-04-28' });
  });

  it('zonder een verplicht deel of zonder ondertekening is er geen besluit', () => {
    const dag = kalenderdatum('2027-03-15');
    expect(stelBesluitOp(vast(), aanvraag, LEGE_BESLUITINHOUD, dag)).toBeUndefined();
    expect(stelBesluitOp(vast({ functie: null }), aanvraag, vol(), dag)).toBeUndefined();
    expect(stelBesluitOp(vast({ mandaatbesluit: null }), aanvraag, vol(), dag)).toBeUndefined();
  });

  it('na een verwijzing: het verzoek en het soort arts, een eigen sjabloon en voorschrift, en niet "uw aanvraag" (R-114)', () => {
    const naVerwijzing = { verwijzer: 'huisarts', afwijking: null } as const;
    const dag = kalenderdatum('2027-03-15');
    const besluit = stelBesluitOp(vast({ naVerwijzing: true }), { ...aanvraag, naVerwijzing }, vol(), dag);
    expect(Object.keys(besluit ?? {}).sort()).toEqual([...VASTGESTELD_NA_VERWIJZING_VELDEN].sort());
    expect(besluit).toMatchObject({
      sjabloonversie: 'na verwijzing 2027-01',
      wettelijkVoorschrift: 'Jeugdwet, art. 2.3 en art. 2.6 lid 1 onder e',
      naVerwijzing,
      besluit:
        'Op 8 februari 2027 vroeg Aanbieder Vlietdorp (synthetisch) ons om ambulante jeugdhulp voor Kai Synthetisch, na een verwijzing door de huisarts. Wij ' +
        'kennen die hulp toe, in natura: 2 uur per week, van 1 april 2027 tot en met 30 september 2027, door Aanbieder Vlietdorp (synthetisch).',
    });
  });
});

describe('de dag waarop een besluit per post is verstuurd', () => {
  const feiten = {
    dagtekening: kalenderdatum('2027-03-15'),
    briefGeopendOp: [kalenderdatum('2027-03-16'), kalenderdatum('2027-03-18')],
    vandaag: kalenderdatum('2027-03-19'),
  };

  it.each(['2027-03-16', '2027-03-17', '2027-03-19'])('%s kan', (dag) => {
    expect(toetsVerzenddag(dag, feiten)).toEqual({ geldig: true, dag });
  });

  it.each([
    ['', 'verzenddag is geen datum'],
    ['17 maart 2027', 'verzenddag is geen datum'],
    ['2027-03-20', 'verzenddag in de toekomst'],
    ['2027-03-14', 'verzenddag voor het vaststellen'],
    ['2027-03-15', 'brief nog niet geopend'],
  ])('"%s" geeft "%s"', (dag, fout) => {
    expect(toetsVerzenddag(dag, feiten)).toEqual({ geldig: false, fout });
  });

  it('zonder geopende brief is er niets verstuurd', () => {
    expect(toetsVerzenddag('2027-03-19', { ...feiten, briefGeopendOp: [] })).toEqual({
      geldig: false,
      fout: 'brief nog niet geopend',
    });
  });
});
