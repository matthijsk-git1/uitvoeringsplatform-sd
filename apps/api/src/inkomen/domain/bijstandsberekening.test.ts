import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  berekenAanvraag,
  berekeningsfout,
  type Bijstandsberekening,
  type Bijstandsinvoer,
  isGelijk,
  rekenNa,
  nieuweVaststelling,
  verbruikBij,
} from './bijstandsberekening.js';
import type { VastgesteldePeriode } from './draagkrachtperiode.js';
import { centen } from './centen.js';
import type { Parameterrij } from './parameters.js';
import { HEUVELSTAD, rij, VLIETDORP } from './parameters.testhulp.js';
import type { Rekenregels } from './rekenregels.js';
import { REKENREGELS_2027_UITGAVE_1 } from './rekenregels-2027-uitgave-1.js';

// Concept-cases uit docs/context/inkomen/wacht-op-plan/.

const FEBRUARI = kalenderdatum('2027-02-08');

const invoer = (anders: Partial<Bijstandsinvoer> = {}): Bijstandsinvoer => ({
  noodzakelijkeKosten: centen(42_400),
  maandinkomen: centen(180_000),
  vermogen: { bovenDeGrens: false, getoondeGrens: centen(826_500) },
  andereKosten: [],
  eerdereKosten: null,
  verlaging: null,
  ...anders,
});

function bereken(
  anders: Partial<Bijstandsinvoer> = {},
  rijen: readonly Parameterrij[] = VLIETDORP,
): Bijstandsberekening {
  const poging = berekenAanvraag(invoer(anders), FEBRUARI, rijen);
  if (poging.soort !== 'berekend') throw new Error(`Niet berekend: ${poging.soort}`);
  return poging.berekening;
}

describe('de berekening bij een aanvraag (R-065 tot en met R-067)', () => {
  it('V-I3: van de draagkracht naar het bedrag, met de periode en de drempel erbij', () => {
    expect(bereken()).toMatchObject({
      regels: '2027-01-01, uitgave 1',
      periode: { begin: '2027-02-01', einde: '2028-01-31' },
      draagkracht: 37_404,
      draagkrachtNogOver: 37_404,
      zelfTeDragen: 37_404,
      bijstand: 4_996,
      drempel: { uitkomst: 'niet toegepast' },
    });
  });

  it('wat al aan andere bijzondere kosten opging, telt niet nog een keer', () => {
    const andereKosten = [
      { bedrag: centen(5_000), herkomst: 'nota tandarts' },
      { bedrag: centen(2_404), herkomst: 'nota bril' },
    ];
    expect(bereken({ andereKosten })).toMatchObject({
      draagkracht: 37_404,
      draagkrachtNogOver: 30_000,
      zelfTeDragen: 30_000,
      bijstand: 12_400,
    });
  });

  it('V-I5: past de gemeente de drempel toe en komen de kosten er niet boven, dan zijn de eerdere kosten nodig', () => {
    const laag = { noodzakelijkeKosten: centen(10_500), maandinkomen: centen(144_805) };

    expect(bereken(laag, HEUVELSTAD).drempel).toEqual({ uitkomst: 'eerdere kosten nodig', drempelbedrag: 18_100 });
    expect(
      bereken({ ...laag, eerdereKosten: { bedrag: centen(7_600), herkomst: 'nota' } }, HEUVELSTAD).drempel,
    ).toEqual({
      uitkomst: 'weigeren kan',
      drempelbedrag: 18_100,
    });
    expect(bereken({ ...laag, eerdereKosten: { bedrag: centen(7_601), herkomst: 'nota' } }, HEUVELSTAD)).toMatchObject({
      drempel: { uitkomst: 'erboven' },
      bijstand: 10_500,
    });
  });

  it('V-I19: zonder norm voor de maand van aanvraag is er geen berekening', () => {
    const zonder = VLIETDORP.filter((r) => r.naam !== 'norm alleenstaande');
    expect(berekenAanvraag(invoer(), FEBRUARI, zonder)).toEqual({
      soort: 'parameters ontbreken',
      dag: '2027-02-01',
      namen: ['norm alleenstaande'],
    });
  });
});

describe('V-I22: twee aanvragen in één draagkrachtperiode (R-065)', () => {
  const JUNI = kalenderdatum('2027-06-14');
  const berekend = (poging: ReturnType<typeof berekenAanvraag>): Bijstandsberekening => {
    if (poging.soort !== 'berekend') throw new Error(poging.soort);
    return poging.berekening;
  };
  const eerste = bereken({ noodzakelijkeKosten: centen(10_500) });
  /** De periode zoals het besluit op aanvraag 1 haar achterlaat. */
  const periode: VastgesteldePeriode = {
    ...eerste.periode,
    vaststelling: 1,
    bedrag: eerste.geldendeDraagkracht,
    verbruik: [{ aanvraag: 'IA-1', bedrag: verbruikBij(eerste, null), herkomst: null }],
  };
  const tweede = (anders: Partial<Bijstandsinvoer> = {}, perioden = [periode]) =>
    berekend(berekenAanvraag(invoer(anders), JUNI, VLIETDORP, perioden));

  it('aanvraag 1 wordt afgewezen en verbruikt € 105,00', () => {
    expect(eerste).toMatchObject({ bijstand: 0, zelfTeDragen: 10_500, geldendeDraagkracht: 37_404 });
    expect(verbruikBij(eerste, null)).toBe(10_500);
    expect(nieuweVaststelling(eerste)).toEqual({ volgnummer: 1, bedrag: 37_404, reden: null });
  });

  it('aanvraag 2 opent geen nieuwe periode en krijgt € 154,96; daarna is er niets meer over', () => {
    const berekening = tweede();
    expect(berekening).toMatchObject({
      periode: { begin: '2027-02-01', einde: '2028-01-31' },
      lopend: { vaststelling: 1, bedrag: 37_404, verbruikt: 10_500 },
      draagkrachtNogOver: 26_904,
      bijstand: 15_496,
    });
    expect(verbruikBij(berekening, berekening.bijstand)).toBe(26_904);
    expect(nieuweVaststelling(berekening)).toBeNull();
    // Zonder het eerdere verbruik gaf Nora € 105,00 twee keer uit.
    expect(tweede({}, []).bijstand).toBe(4_996);
  });

  it('wat Nora in april al aan andere kosten besteedde, telt ook', () => {
    const andereKosten = [{ bedrag: centen(5_000), herkomst: 'Synthetische nota' }];
    expect(tweede({ andereKosten })).toMatchObject({ draagkrachtNogOver: 21_904, bijstand: 20_496 });
  });

  it('een hoger inkomen verandert niets; een lager alleen op verzoek, met een reden', () => {
    const hoger = tweede({ maandinkomen: centen(200_000) });
    expect(hoger).toMatchObject({ draagkracht: 157_404, geldendeDraagkracht: 37_404, bijstand: 15_496 });
    expect(berekeningsfout({ ...hoger, invoer: { ...hoger.invoer, verlaging: 'Verzoek' } }, JUNI)).toBe(
      'draagkracht wordt niet lager',
    );

    const lager = { maandinkomen: centen(175_766) };
    expect(tweede(lager)).toMatchObject({ draagkracht: 12_000, geldendeDraagkracht: 37_404, bijstand: 15_496 });
    const opVerzoek = tweede({ ...lager, verlaging: 'Verzoek van 14 juni' });
    expect(opVerzoek).toMatchObject({ geldendeDraagkracht: 12_000, draagkrachtNogOver: 1_500, bijstand: 40_900 });
    expect(berekeningsfout(opVerzoek, JUNI)).toBeNull();
    expect(nieuweVaststelling(opVerzoek)).toEqual({ volgnummer: 2, bedrag: 12_000, reden: 'Verzoek van 14 juni' });
    expect(berekeningsfout(tweede({ ...lager, verlaging: ' ' }), JUNI)).toBe('verlaging zonder reden');
    expect(berekeningsfout(tweede({ ...lager, verlaging: 'x'.repeat(501) }), JUNI)).toBe(
      'reden voor verlaging te lang',
    );
    expect(berekeningsfout(bereken({ verlaging: 'Verzoek' }), FEBRUARI)).toBe('draagkracht wordt niet lager');
  });

  it('narekenen geeft hetzelfde, ook als er daarna meer is verbruikt', () => {
    const berekening = tweede();
    expect(rekenNa(berekening, JUNI)).toEqual(berekening);
  });

  it('het verbruik is wat de inwoner zelf draagt, ook als de gemeente van haar beleid afwijkt', () => {
    expect(verbruikBij(tweede(), centen(40_000))).toBe(2_400);
    expect(verbruikBij(tweede(), centen(42_400))).toBe(0);
  });
});

describe('een bewaarde berekening (V-I7; ADR-0048)', () => {
  const bewaard = bereken({ andereKosten: [{ bedrag: centen(100), herkomst: 'nota' }] });
  const correctie = rij('norm alleenstaande', 150_000, {
    id: 'correctie',
    geregistreerdOp: new Date('2027-03-01T09:00:00Z'),
  });

  it('narekenen geeft hetzelfde, ook als er een nieuwe norm of een nieuwe uitgave van de regels is', () => {
    const nieuwer: Rekenregels = {
      ...REKENREGELS_2027_UITGAVE_1,
      uitgave: 2,
      bijstand: () => ({ zelfTeDragen: centen(0), bijstand: centen(1) }),
    };
    expect(rekenNa(bewaard, FEBRUARI, [REKENREGELS_2027_UITGAVE_1, nieuwer])).toEqual(bewaard);
  });

  it('verandert iemand een oude uitgave, dan valt dat op', () => {
    const veranderd: Rekenregels = {
      ...REKENREGELS_2027_UITGAVE_1,
      drempel: () => ({ uitkomst: 'weigeren kan', drempelbedrag: centen(1) }),
    };
    expect(isGelijk(rekenNa(bewaard, FEBRUARI, [veranderd]), bewaard)).toBe(false);
    expect(isGelijk(rekenNa(bewaard, FEBRUARI), bewaard)).toBe(true);
  });

  it('een correctie van de norm maakt een nieuwe berekening anders, ook als het bedrag gelijk blijft', () => {
    const zelfdeWaarde = { ...correctie, waarde: 144_805 };
    expect(isGelijk(bereken({}, [...VLIETDORP, zelfdeWaarde]), bereken())).toBe(false);
    expect(isGelijk(bereken({}, [...VLIETDORP]), bereken())).toBe(true);
  });
});

describe('wat de consulent opgeeft', () => {
  const fout = (anders: Partial<Bijstandsinvoer>, rijen: readonly Parameterrij[]) =>
    berekeningsfout(bereken({ maandinkomen: centen(144_805), ...anders }, rijen), FEBRUARI);
  const bedrag = (herkomst: string) => ({ bedrag: centen(5_000), herkomst });

  it('elk bedrag heeft een herkomst van beperkte lengte', () => {
    expect(fout({ andereKosten: [bedrag('nota')] }, VLIETDORP)).toBeNull();
    expect(fout({ andereKosten: [bedrag(' ')] }, VLIETDORP)).toBe('bedrag zonder herkomst');
    expect(fout({ andereKosten: [bedrag('x'.repeat(501))] }, VLIETDORP)).toBe('herkomst te lang');
  });

  it('eerdere kosten alleen als de drempel erom vraagt (R-066)', () => {
    const laag = { noodzakelijkeKosten: centen(10_500) };
    expect(fout(laag, HEUVELSTAD)).toBe('eerdere kosten nodig');
    expect(
      fout({ ...laag, eerdereKosten: { bedrag: centen(0), herkomst: 'geen, zegt de inwoner' } }, HEUVELSTAD),
    ).toBeNull();
    expect(fout({ eerdereKosten: bedrag('nota') }, HEUVELSTAD)).toBe('eerdere kosten niet nodig');
    expect(fout({ ...laag, eerdereKosten: bedrag('nota') }, VLIETDORP)).toBe('eerdere kosten niet nodig');
  });
});
