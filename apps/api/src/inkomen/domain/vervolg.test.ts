import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { berekenAanvraag, type Bijstandsberekening } from './bijstandsberekening.js';
import { centen } from './centen.js';
import type { Inkomensfeit } from './inkomensfeit.js';
import { VLIETDORP } from './parameters.testhulp.js';
import { type EersteBesluit, MAX_TOELICHTING, toelichtingsfout, vervolgOp, vervolgtaken } from './vervolg.js';

// R-070 De Raad verlaagt de eigen bijdrage nadat de gemeente een besluit nam (docs/context/inkomen/regels.md; V-I8, V-I18, V-I26). Synthetisch.

const VANDAAG = kalenderdatum('2027-06-14');

const feit = (volgnummer: number, waarde: object, dag: string, vervangt: number | null = null) =>
  ({
    ...waarde,
    volgnummer,
    geldtVanaf: kalenderdatum(dag),
    bekendOp: kalenderdatum(dag),
    vervangt,
  }) as Inkomensfeit;
const bijdrage = (volgnummer: number, bedrag: number, dag: string, vervangt: number | null = null) =>
  feit(volgnummer, { soort: 'eigen bijdrage', bedrag }, dag, vervangt);
const teruggave = (volgnummer: number, bedrag: number, dag: string, vervangt: number | null = null) =>
  feit(volgnummer, { soort: 'teruggave', bedrag, betaaldDoor: 'Raad', stuk: 'brief' }, dag, vervangt);
const ingetrokken = (volgnummer: number, dag: string) =>
  feit(volgnummer, { soort: 'toevoeging ingetrokken', reden: 'eigen bijdrage niet betaald' }, dag);

function gerekend(kosten: number, maandinkomen: number): Bijstandsberekening {
  const poging = berekenAanvraag(
    {
      noodzakelijkeKosten: centen(kosten),
      maandinkomen: centen(maandinkomen),
      vermogen: { bovenDeGrens: false, getoondeGrens: centen(826_500) },
      andereKosten: [],
      eerdereKosten: null,
      verlaging: null,
    },
    kalenderdatum('2027-02-08'),
    VLIETDORP,
  );
  if (poging.soort !== 'berekend') throw new Error(poging.soort);
  return poging.berekening;
}

/** V-I8: € 424,00 toegekend, zonder draagkracht. Het besluit rust op de feiten 1 tot en met 4. */
const NORA: EersteBesluit = { bedrag: centen(42_400), berekening: gerekend(42_400, 144_805), feit: 4 };
/** V-I3: een deel betaalt de inwoner zelf. */
const MET_DRAAGKRACHT: EersteBesluit = { bedrag: centen(4_996), berekening: gerekend(42_400, 180_000), feit: 4 };
const VERLAAGD = bijdrage(5, 19_600, '2027-04-19');
const TERUG = teruggave(6, 22_800, '2027-05-03');

describe('vervolgOp (R-070)', () => {
  it('V-I8, punt 2: het verschil is 228,00, met dezelfde invoer als toen', () => {
    expect(vervolgOp(NORA, [VERLAAGD, TERUG], [], VANDAAG)).toEqual({
      toegekend: 42_400,
      eigenBijdrageToen: 42_400,
      eigenBijdrageNu: 19_600,
      bijstandNu: 19_600,
      verschil: 22_800,
      teruggekregen: 22_800,
      eerderBesloten: 0,
      hoogstens: 22_800,
      draagkrachtVrij: 0,
    });
  });

  it('V-I8, punt 5: zonder teruggave is er niets terug te vorderen', () => {
    expect(vervolgOp(NORA, [VERLAAGD], [], VANDAAG)).toMatchObject({ verschil: 22_800, hoogstens: 0 });
  });

  it('V-I8, punt 6: nooit meer dan is toegekend, en de rest van de verlaging maakt draagkracht vrij (J15)', () => {
    expect(MET_DRAAGKRACHT.berekening.bijstand).toBe(4_996);
    expect(vervolgOp(MET_DRAAGKRACHT, [VERLAAGD, TERUG], [], VANDAAG)).toMatchObject({
      bijstandNu: 0,
      verschil: 4_996,
      hoogstens: 4_996,
      draagkrachtVrij: 17_804,
    });
  });

  it('nooit meer dan de inwoner werkelijk terugkreeg', () => {
    const deel = teruggave(6, 10_000, '2027-05-03');
    expect(vervolgOp(NORA, [VERLAAGD, deel], [], VANDAAG).hoogstens).toBe(10_000);
    expect(vervolgOp(NORA, [VERLAAGD, deel, teruggave(7, 12_800, '2027-05-17')], [], VANDAAG).hoogstens).toBe(22_800);
  });

  it('V-I18: na het tweede besluit telt alleen wat er daarna bij kwam', () => {
    const feiten = [VERLAAGD, TERUG, bijdrage(7, 14_600, '2027-06-07'), teruggave(8, 5_000, '2027-06-07')];
    expect(vervolgOp(NORA, feiten, [centen(22_800)], VANDAAG)).toMatchObject({
      verschil: 27_800,
      eerderBesloten: 22_800,
      hoogstens: 5_000,
    });
  });

  it('een teruggave die is gecorrigeerd, telt niet mee', () => {
    const feiten = [VERLAAGD, TERUG, teruggave(7, 0, '2027-05-03', 6)];
    expect(vervolgOp(NORA, feiten, [], VANDAAG)).toMatchObject({ teruggekregen: 0, hoogstens: 0 });
  });

  it('zonder nieuw besluit van de Raad is er geen verschil', () => {
    expect(vervolgOp(NORA, [TERUG], [], VANDAAG)).toMatchObject({ eigenBijdrageNu: 42_400, verschil: 0, hoogstens: 0 });
  });

  it('een hogere eigen bijdrage geeft geen verschil: dat is een nieuwe aanvraag', () => {
    expect(vervolgOp(NORA, [bijdrage(5, 49_600, '2027-04-19')], [], VANDAAG)).toMatchObject({
      verschil: 0,
      draagkrachtVrij: 0,
    });
  });

  it('week de gemeente af van haar beleid, dan blijft het deel dat de inwoner zelf betaalt gelijk (J17)', () => {
    const afgeweken: EersteBesluit = { ...MET_DRAAGKRACHT, bedrag: centen(40_000) };
    expect(vervolgOp(afgeweken, [VERLAAGD, TERUG], [], VANDAAG)).toMatchObject({
      bijstandNu: 17_200,
      verschil: 22_800,
    });
  });
});

describe('vervolgtaken (R-070)', () => {
  const som = (bedragen: readonly number[]) => centen(bedragen.reduce((totaal, b) => totaal + b, 0));
  /** Elk eerder besluit vorderde alles terug wat kon. */
  const taken = (feiten: readonly Inkomensfeit[], afgehandeld: number[] = [], eerder: number[] = [], besluit = NORA) =>
    vervolgtaken(
      feiten,
      besluit.feit,
      vervolgOp(
        besluit,
        feiten,
        eerder.map((b) => centen(b)),
        VANDAAG,
      ),
      new Set(afgehandeld),
      VANDAAG,
      som(eerder),
    );

  it('zonder nieuwe feiten is er niets te doen', () => expect(taken([])).toEqual([]));

  it('V-I8: is het geld terug, dan beoordeelt de consulent een terugvordering', () => {
    expect(taken([VERLAAGD, TERUG])).toEqual([{ soort: 'terugvordering beoordelen', feit: 6 }]);
  });

  it('die taak gaat alleen weg met een besluit', () => {
    expect(taken([VERLAAGD, TERUG], [5, 6])).toEqual([{ soort: 'terugvordering beoordelen', feit: 6 }]);
    expect(taken([VERLAAGD, TERUG], [], [22_800])).toEqual([]);
  });

  it('V-I26: is er niets terugbetaald, dan is dat een taak voor een mens, tot hij haar afhandelt', () => {
    expect(taken([VERLAAGD])).toEqual([{ soort: 'teruggave nagaan', feit: 5 }]);
    expect(taken([VERLAAGD], [5])).toEqual([]);
  });

  it('kwam een deel terug, dan blijft de rest na te gaan', () => {
    const deel = teruggave(6, 10_000, '2027-05-03');
    expect(taken([VERLAAGD, deel]).map((t) => t.soort)).toEqual(['terugvordering beoordelen', 'teruggave nagaan']);
    expect(taken([VERLAAGD, deel], [], [10_000]).map((t) => t.soort)).toEqual(['teruggave nagaan']);
  });

  it('V-I26, punt 4: een ingetrokken toevoeging is een taak, met de reden bij het feit', () => {
    expect(taken([ingetrokken(5, '2027-04-19')])).toEqual([{ soort: 'toevoeging ingetrokken', feit: 5 }]);
    expect(taken([ingetrokken(5, '2027-04-19')], [5])).toEqual([]);
  });

  it('gaat de eigen bijdrage omhoog, dan vertelt de consulent de inwoner dat hij opnieuw kan aanvragen', () => {
    expect(taken([bijdrage(5, 49_600, '2027-04-19')])).toEqual([{ soort: 'eigen bijdrage hoger', feit: 5 }]);
    // Ook na een eerdere verlaging: dan kan er te veel zijn teruggevorderd.
    const heenEnWeer = [VERLAAGD, TERUG, bijdrage(7, 25_000, '2027-06-07')];
    expect(taken(heenEnWeer, [], [22_800])).toEqual([
      { soort: 'eigen bijdrage hoger', feit: 7 },
      { soort: 'terugvordering te hoog', feit: 7 },
    ]);
    expect(taken(heenEnWeer, [7], [22_800])).toEqual([]);
  });

  it('blijkt na een terugvordering dat er minder terugkwam, dan zoekt een mens het uit', () => {
    const minder = { ...teruggave(7, 10_000, '2027-05-03'), vervangt: 6 };
    expect(taken([VERLAAGD, TERUG, minder], [5], [22_800])).toEqual([{ soort: 'terugvordering te hoog', feit: 7 }]);
    expect(taken([VERLAAGD, TERUG, minder], [5, 7], [22_800])).toEqual([]);
  });
});

describe('toelichtingsfout', () => {
  it.each([
    ['', 'geen toelichting'],
    ['  ', 'geen toelichting'],
    ['a'.repeat(MAX_TOELICHTING + 1), 'toelichting te lang'],
    ['Nora betaalt haar advocaat in termijnen; ik bel haar in juli.', null],
  ])('%#', (tekst, fout) => expect(toelichtingsfout(tekst)).toBe(fout));
});
