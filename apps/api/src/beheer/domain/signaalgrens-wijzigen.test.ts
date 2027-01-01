import { describe, expect, it } from 'vitest';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { KADERS, type Signaalgrensrij, TERMIJNEN } from '../../signaalgrens/domain/signaalgrens.js';
import {
  type LopendeZaken,
  magGrensIngaan,
  magGrensIntrekken,
  magGrensKiezen,
  signaalgevolgen,
} from './signaalgrens-wijzigen.js';

// R-077 Wat de beheerder aan een signaalgrens mag wijzigen, en wat dat doet. Synthetisch.
const VANDAAG = kalenderdatum('2027-02-15');
const MAART = kalenderdatum('2027-03-01');
const rij = (volgnummer: number, dag: string, dagen: number | null): Signaalgrensrij => ({
  volgnummer,
  termijn: 'wmo-onderzoek',
  geldtVan: kalenderdatum(dag),
  dagen,
});
const RIJEN = [rij(3, '2027-02-01', 10), rij(7, '2027-03-01', 21)];

describe('een grens vastleggen (R-077)', () => {
  it.each([
    ['vandaag iets anders', 12, '2027-02-15', null],
    ['een ander aantal op een dag waar al iets gepland staat', 20, '2027-03-01', null],
    ['wat er op die dag al zou gelden', 21, '2027-04-01', 'niets veranderd'],
    ['gisteren', 12, '2027-02-14', 'dag in het verleden'],
    ['te weinig dagen', 6, '2027-03-01', 'dagen buiten de grenzen'],
    ['te veel dagen', 29, '2027-03-01', 'dagen buiten de grenzen'],
  ] as const)('%s', (_wat, dagen, dag, fout) => {
    const wens = { dagen, ingangsdag: kalenderdatum(dag) };
    expect(magGrensKiezen(RIJEN, 'wmo-onderzoek', 7, wens, VANDAAG)).toBe(fout);
  });

  it('de laagste en de hoogste mogen zelf, bij elke termijn', () => {
    for (const termijn of TERMIJNEN) {
      const { laagste, hoogste, standaard } = KADERS[termijn];
      const mag = (dagen: number) => magGrensIngaan([], termijn, { dagen, ingangsdag: VANDAAG }, VANDAAG);
      expect([laagste - 1, laagste, hoogste, hoogste + 1, standaard].map(mag)).toEqual([
        'dagen buiten de grenzen',
        null,
        null,
        'dagen buiten de grenzen',
        'niets veranderd',
      ]);
    }
  });

  it('wie een oudere stand zag, overschrijft niets; wat een ander bij een andere termijn deed, telt niet', () => {
    const wens = { dagen: 12, ingangsdag: VANDAAG };
    for (const gezien of [0, 3, 8]) {
      expect(magGrensKiezen(RIJEN, 'wmo-onderzoek', gezien, wens, VANDAAG)).toBe('intussen gewijzigd');
      expect(magGrensIntrekken(RIJEN, 'wmo-onderzoek', gezien, MAART, VANDAAG)).toBe('intussen gewijzigd');
    }
    const jeugd = { ...rij(9, '2027-02-15', 20), termijn: 'jeugd-beslissen' } as const;
    expect(magGrensKiezen([...RIJEN, jeugd], 'wmo-onderzoek', 7, wens, VANDAAG)).toBeNull();
  });
});

describe('een geplande grens intrekken (R-077)', () => {
  it('kan tot de ingangsdag, en alleen wat er gepland staat', () => {
    const mag = (dag: Kalenderdatum, vandaag: Kalenderdatum, rijen = RIJEN, versie = 7) =>
      magGrensIntrekken(rijen, 'wmo-onderzoek', versie, dag, vandaag);
    expect(mag(MAART, VANDAAG)).toBeNull();
    expect(mag(MAART, MAART)).toBe('geen geplande wijziging');
    expect(mag(kalenderdatum('2027-04-01'), VANDAAG)).toBe('geen geplande wijziging');
    expect(mag(MAART, VANDAAG, [...RIJEN, rij(8, '2027-03-01', null)], 8)).toBe('geen geplande wijziging');
  });
});

describe('de gevolgen vooraf (R-077)', () => {
  const zaken = (
    begindag: string,
    aantal: number,
    aanvulling: LopendeZaken['aanvulling'] = null,
    uitstel: LopendeZaken['uitstel'] = [],
  ): LopendeZaken => ({
    begindag: kalenderdatum(begindag),
    aantal,
    aanvulling,
    uitstel,
  });
  // Twee perioden met één dag dubbel: samen veertien dagen.
  const UITSTEL = [
    { eersteDag: kalenderdatum('2027-02-10'), laatsteDag: kalenderdatum('2027-02-16') },
    { eersteDag: kalenderdatum('2027-02-16'), laatsteDag: kalenderdatum('2027-02-23') },
  ];
  const GRENS = { nu: 14, straks: 21 };

  it('telt elke groep met haar aantal; vandaag en verstreken staan niet op "let op"', () => {
    // Zes weken na 4 januari is vandaag, na 1 januari was vrijdag 12 februari; na 11 en 21 januari nog 7 en 17 dagen.
    const rijen = [zaken('2027-01-04', 5), zaken('2027-01-01', 4), zaken('2027-01-11', 2), zaken('2027-01-21', 3)];
    expect(signaalgevolgen('wmo-onderzoek', rijen, GRENS, VANDAAG)).toEqual({ lopend: 14, letOpNu: 2, letOpStraks: 5 });
  });

  it('een lagere grens geeft er minder, en zonder zaken is alles nul', () => {
    const rijen = [zaken('2027-01-11', 2), zaken('2027-01-21', 3)];
    const lager = signaalgevolgen('wmo-onderzoek', rijen, { nu: 21, straks: 7 }, VANDAAG);
    expect(lager).toEqual({ lopend: 5, letOpNu: 5, letOpStraks: 2 });
    expect(signaalgevolgen('jeugd-beslissen', [], GRENS, VANDAAG)).toEqual({ lopend: 0, letOpNu: 0, letOpStraks: 0 });
  });

  it('elke termijn telt met haar eigen duur', () => {
    // Twee weken na 8 februari is nog 7 dagen, acht weken is nog 49 dagen.
    const rijen = [zaken('2027-02-08', 1)];
    const straks = (termijn: Parameters<typeof signaalgevolgen>[0], dagen: number) =>
      signaalgevolgen(termijn, rijen, { nu: 1, straks: dagen }, VANDAAG).letOpStraks;
    expect([straks('wmo-beslissen', 6), straks('wmo-beslissen', 7)]).toEqual([0, 1]);
    expect([straks('jeugd-beslissen', 48), straks('jeugd-beslissen', 49)]).toEqual([0, 1]);
    expect([straks('inkomen-beslissen', 48), straks('inkomen-beslissen', 49)]).toEqual([0, 1]);
  });

  it('bij bijzondere bijstand telt een zaak die op stukken wacht niet mee, en komen de dagen van wachten erbij', () => {
    // Aangevraagd op 28 december: acht weken later is 22 februari, over 7 dagen.
    const vroeg = (aangevuldOp: string | null, uiterlijk = '2027-03-01') => ({
      gevraagdOp: kalenderdatum('2027-01-04'),
      uiterlijk: kalenderdatum(uiterlijk),
      aangevuldOp: aangevuldOp === null ? null : kalenderdatum(aangevuldOp),
    });
    const bij = (aanvulling: LopendeZaken['aanvulling'], straks: number) =>
      signaalgevolgen('inkomen-beslissen', [zaken('2026-12-28', 1, aanvulling)], { nu: 1, straks }, VANDAAG);
    expect(bij(null, 7)).toEqual({ lopend: 1, letOpNu: 0, letOpStraks: 1 });
    expect(bij(vroeg(null), 28)).toEqual({ lopend: 0, letOpNu: 0, letOpStraks: 0 });
    // Tien dagen gewacht: het einde schuift naar 4 maart, over 17 dagen.
    expect([bij(vroeg('2027-01-14'), 16).letOpStraks, bij(vroeg('2027-01-14'), 17).letOpStraks]).toEqual([0, 1]);
    // De termijn om aan te vullen ging ongebruikt voorbij, ook na tien dagen.
    expect(bij(vroeg(null, '2027-01-14'), 17)).toEqual({ lopend: 1, letOpNu: 0, letOpStraks: 1 });
  });

  it('uitstel waarmee de aanvrager instemde, komt bij de termijn (R-089 van wmo-aanvraag, R-094 van jeugd)', () => {
    // Na 8 februari nog 7 dagen bij de Wmo en 49 bij Jeugd; met veertien dagen uitstel 21 en 63.
    const straks = (termijn: Parameters<typeof signaalgevolgen>[0], dagen: number) =>
      signaalgevolgen(termijn, [zaken('2027-02-08', 1, null, UITSTEL)], { nu: 1, straks: dagen }, VANDAAG).letOpStraks;
    expect([straks('wmo-beslissen', 20), straks('wmo-beslissen', 21)]).toEqual([0, 1]);
    expect([straks('jeugd-beslissen', 62), straks('jeugd-beslissen', 63)]).toEqual([0, 1]);
  });

  it('ook bij de Wmo en Jeugd staat een zaak die op een aanvulling wacht stil, en telt een dag in uitstel en wachten één keer (R-090, R-094)', () => {
    const vraag = (aangevuldOp: string | null) => ({
      gevraagdOp: kalenderdatum('2027-02-09'),
      uiterlijk: kalenderdatum('2027-02-22'),
      aangevuldOp: aangevuldOp === null ? null : kalenderdatum(aangevuldOp),
    });
    for (const [termijn, zonder] of [
      ['wmo-beslissen', 7],
      ['jeugd-beslissen', 49],
    ] as const) {
      const bij = (rij: LopendeZaken, straks: number) =>
        signaalgevolgen(termijn, [rij], { nu: 1, straks }, VANDAAG).letOpStraks;
      expect(signaalgevolgen(termijn, [zaken('2027-02-08', 1, vraag(null))], GRENS, VANDAAG).lopend).toBe(0);
      // Vier dagen gewacht, van 10 tot en met 13 februari; met het uitstel erbij blijven het de veertien dagen van het uitstel.
      const aangevuld = zaken('2027-02-08', 1, vraag('2027-02-13'));
      expect([bij(aangevuld, zonder + 3), bij(aangevuld, zonder + 4)]).toEqual([0, 1]);
      const samen = { ...aangevuld, uitstel: UITSTEL };
      expect([bij(samen, zonder + 13), bij(samen, zonder + 14)]).toEqual([0, 1]);
    }
  });

  it('een einde buiten de feestdagentabel telt niet mee, en geeft geen fout', () => {
    const rijen = [zaken('2095-02-01', 9), zaken('2027-01-11', 2)];
    expect(signaalgevolgen('wmo-onderzoek', rijen, GRENS, VANDAAG).lopend).toBe(2);
  });
});
