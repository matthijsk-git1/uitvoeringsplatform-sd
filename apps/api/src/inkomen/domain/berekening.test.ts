import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  berekenBijstand,
  berekenDraagkracht,
  type Draagkrachtberekening,
  opnieuwUitvoeren,
  toetsDrempel,
} from './berekening.js';
import { centen, HOOGSTE_BEDRAG } from './centen.js';
import type { Parameterrij } from './parameters.js';
import { HEUVELSTAD, rij, VLIETDORP } from './parameters.testhulp.js';
import type { Rekenregels, Vermogen } from './rekenregels.js';
import { REKENREGELS_2027_UITGAVE_1 } from './rekenregels-2027-uitgave-1.js';

// Concept-cases uit docs/context/inkomen/wacht-op-plan/.

const ONDER_DE_GRENS: Vermogen = { bovenDeGrens: false, getoondeGrens: centen(826_500) };
const FEBRUARI = '2027-02-08';

function draagkracht(
  maandinkomen: number,
  rijen: readonly Parameterrij[] = VLIETDORP,
  { vermogen = ONDER_DE_GRENS, op = FEBRUARI }: { vermogen?: Vermogen; op?: string } = {},
): Draagkrachtberekening {
  const poging = berekenDraagkracht({ maandinkomen: centen(maandinkomen), vermogen }, kalenderdatum(op), rijen);
  if (poging.soort !== 'berekend') throw new Error(`Niet berekend: ${poging.soort}`);
  return poging.berekening;
}

describe('de draagkracht en de bijstand (R-065, R-067)', () => {
  it('V-I1: op bijstandsniveau is er geen draagkracht, dus de hele eigen bijdrage', () => {
    const berekening = draagkracht(144_805);

    expect(berekening.draagkracht).toBe(0);
    expect(berekening.stappen.vrijgesteldInkomenInTienduizendsten).toBe(173_766 * 10_000);
    expect(berekenBijstand(centen(19_600), berekening, []).bijstand).toBe(19_600);
  });

  it('V-I3: een deel uit eigen draagkracht', () => {
    const berekening = draagkracht(180_000);

    expect(berekening).toMatchObject({
      regels: '2027-01-01, uitgave 1',
      draagkracht: 37_404,
      stappen: {
        uitVermogen: 0,
        vrijgesteldInkomenInTienduizendsten: 1_737_660_000,
        inkomenDaarbovenInTienduizendsten: 62_340_000,
        uitInkomenVoorAfronden: '37404',
        uitInkomen: 37_404,
      },
    });
    expect(berekenBijstand(centen(42_400), berekening, [])).toEqual({
      draagkrachtNogOver: 37_404,
      zelfTeDragen: 37_404,
      bijstand: 4_996,
    });
  });

  it('V-I3: met het beleid van Heuvelstad volgt een afwijzing', () => {
    const berekening = draagkracht(180_000, HEUVELSTAD);

    expect(berekening.draagkracht).toBe(147_819);
    expect(berekenBijstand(centen(42_400), berekening, []).bijstand).toBe(0);
  });

  it('V-I4: draagkracht hoger dan de kosten geeft nul, en verbruikt alleen de kosten', () => {
    const berekening = draagkracht(190_000);

    expect(berekening.draagkracht).toBe(97_404);
    expect(berekenBijstand(centen(42_400), berekening, [])).toMatchObject({ zelfTeDragen: 42_400, bijstand: 0 });
  });

  it('V-I6: één keer afronden, aan het eind, naar beneden', () => {
    const berekening = draagkracht(150_002, HEUVELSTAD);

    expect(berekening.stappen).toMatchObject({
      inkomenDaarbovenInTienduizendsten: 5_197 * 10_000,
      uitInkomenVoorAfronden: '21827.4',
      uitInkomen: 21_827,
    });
    // Afronden per maand zou € 205,72 geven.
    expect(berekenBijstand(centen(42_400), berekening, []).bijstand).toBe(20_573);
  });

  it('een percentage van de norm wordt niet tussendoor afgerond', () => {
    const rijen = [
      ...VLIETDORP.filter((r) => r.naam !== 'vrijgesteld percentage'),
      rij('vrijgesteld percentage', 11_500),
    ];
    // 115% van € 1.448,05 is € 1.665,2575.
    expect(draagkracht(166_526, rijen).stappen).toMatchObject({
      vrijgesteldInkomenInTienduizendsten: 1_665_257_500,
      inkomenDaarbovenInTienduizendsten: 2_500,
      uitInkomenVoorAfronden: '1.5',
      uitInkomen: 1,
    });
  });

  it('V-I17: vermogen boven de grens telt geheel, en een laag inkomen maakt dat niet kleiner', () => {
    const berekening = draagkracht(144_805, VLIETDORP, {
      vermogen: { bovenDeGrens: true, bedrag: centen(846_500) },
    });

    expect(berekening).toMatchObject({ draagkracht: 20_000, stappen: { uitVermogen: 20_000, uitInkomen: 0 } });
    expect(berekenBijstand(centen(42_400), berekening, []).bijstand).toBe(22_400);
  });

  it('vermogen en inkomen tellen op', () => {
    const berekening = draagkracht(180_000, VLIETDORP, {
      vermogen: { bovenDeGrens: true, bedrag: centen(826_600) },
    });
    expect(berekening.draagkracht).toBe(37_504);
  });

  it('zag de inwoner een hogere grens dan nu geldt, dan vraagt de consulent het vermogen opnieuw', () => {
    const poging = berekenDraagkracht(
      { maandinkomen: centen(144_805), vermogen: { bovenDeGrens: false, getoondeGrens: centen(826_501) } },
      kalenderdatum(FEBRUARI),
      VLIETDORP,
    );
    expect(poging).toEqual({ soort: 'vermogen opnieuw vragen', grens: 826_500 });
  });

  it('een heel hoog inkomen rekent precies', () => {
    // 500.000.001 × 3333 × 12 past, in tienduizendsten, niet meer precies in een gewoon getal.
    const rijen = [
      ...VLIETDORP.filter((r) => !['norm alleenstaande', 'draagkrachtpercentage'].includes(r.naam)),
      rij('norm alleenstaande', 0),
      rij('draagkrachtpercentage', 3_333),
    ];
    expect(draagkracht(500_000_001, rijen).stappen).toMatchObject({
      uitInkomenVoorAfronden: '1999800003.9996',
      uitInkomen: 1_999_800_003,
    });
    // Een uitkomst die niet in de database past, is een fout en geen afgekapt bedrag.
    expect(() => draagkracht(HOOGSTE_BEDRAG, rijen)).toThrow('dat in de database past');
  });

  it('V-I22: een tweede aanvraag gebruikt alleen wat er over is', () => {
    const berekening = draagkracht(180_000);

    const eerste = berekenBijstand(centen(10_500), berekening, []);
    expect(eerste).toMatchObject({ zelfTeDragen: 10_500, bijstand: 0 });

    const tweede = berekenBijstand(centen(42_400), berekening, [eerste.zelfTeDragen]);
    expect(tweede).toEqual({ draagkrachtNogOver: 26_904, zelfTeDragen: 26_904, bijstand: 15_496 });

    const metAndereKosten = berekenBijstand(centen(42_400), berekening, [eerste.zelfTeDragen, centen(5_000)]);
    expect(metAndereKosten.bijstand).toBe(20_496);
  });
});

describe('opnieuw uitvoeren (R-067, ADR-0048)', () => {
  const CORRECTIE = rij('norm alleenstaande', 145_005, {
    id: 'correctie',
    geregistreerdOp: new Date('2027-08-01T09:00:00Z'),
  });

  it('V-I7: de norm van juni telt, en een bewaarde berekening verandert niet door een correctie', () => {
    const juli = { geldtVan: kalenderdatum('2027-07-01'), geldtTotEnMet: kalenderdatum('2027-12-31') };
    const rijen = [...VLIETDORP, rij('norm alleenstaande', 147_000, { id: 'juli', ...juli })];
    const bewaard = draagkracht(180_000, rijen, { op: '2027-06-14' });

    expect(bewaard.draagkracht).toBe(37_404);
    expect(opnieuwUitvoeren(bewaard)).toEqual(bewaard);

    const proef = draagkracht(180_000, [...rijen, CORRECTIE], { op: '2027-06-14' });
    expect(proef.draagkracht).toBe(35_964);
    expect(berekenBijstand(centen(42_400), proef, []).bijstand).toBe(6_436);
    expect(opnieuwUitvoeren(bewaard).draagkracht).toBe(37_404);
  });

  it('een nieuwe uitgave telt voor nieuwe berekeningen, en niet voor bewaarde', () => {
    const uitgave2: Rekenregels = {
      ...REKENREGELS_2027_UITGAVE_1,
      uitgave: 2,
      draagkracht: (invoer, p) => ({ ...REKENREGELS_2027_UITGAVE_1.draagkracht(invoer, p), draagkracht: centen(1) }),
    };
    const versies = [REKENREGELS_2027_UITGAVE_1, uitgave2];
    const bewaard = draagkracht(180_000);

    expect(opnieuwUitvoeren(bewaard, versies)).toEqual(bewaard);
    expect(berekenDraagkracht(bewaard.invoer, kalenderdatum(FEBRUARI), VLIETDORP, versies)).toMatchObject({
      berekening: { regels: '2027-01-01, uitgave 2', draagkracht: 1 },
    });
  });

  it('een versie die er niet meer is, geeft een fout en geen ander bedrag', () => {
    expect(() => opnieuwUitvoeren({ ...draagkracht(180_000), regels: '2026-01-01, uitgave 1' })).toThrow(
      'Onbekende rekenregels',
    );
  });
});

describe('niet te rekenen', () => {
  const invoer = { maandinkomen: centen(144_805), vermogen: ONDER_DE_GRENS };

  it('V-I19: ontbreekt de norm van juli, dan geen bedrag maar wat er ontbreekt', () => {
    const rijen = VLIETDORP.map((r) =>
      r.naam === 'norm alleenstaande' ? r : { ...r, geldtTotEnMet: kalenderdatum('2027-12-31') },
    );
    expect(berekenDraagkracht(invoer, kalenderdatum('2027-07-05'), rijen)).toEqual({
      soort: 'parameters ontbreken',
      dag: '2027-07-01',
      namen: ['norm alleenstaande'],
    });
  });

  it('vóór 2027 zijn er geen rekenregels', () => {
    expect(berekenDraagkracht(invoer, kalenderdatum('2026-12-31'), VLIETDORP)).toEqual({
      soort: 'geen rekenregels',
      dag: '2026-12-01',
    });
  });

  it('een eigen drempelbedrag boven het landelijke houdt ook de toets op de drempel tegen', () => {
    const rijen = [...HEUVELSTAD, rij('eigen drempelbedrag', 20_000)];
    expect(
      toetsDrempel({ noodzakelijkeKosten: centen(10_500), eerdereKosten: null }, kalenderdatum(FEBRUARI), rijen).soort,
    ).toBe('eigen drempelbedrag te hoog');
  });
});

describe('het drempelbedrag (R-066)', () => {
  const drempel = (kosten: number, eerder: number | null, rijen: readonly Parameterrij[] = HEUVELSTAD) =>
    toetsDrempel(
      { noodzakelijkeKosten: centen(kosten), eerdereKosten: eerder === null ? null : centen(eerder) },
      kalenderdatum(FEBRUARI),
      rijen,
    );

  it('V-I5: Vlietdorp past de drempel niet toe', () => {
    expect(drempel(10_500, null, VLIETDORP)).toEqual({ soort: 'getoetst', drempel: { uitkomst: 'niet toegepast' } });
  });

  it.each([
    [10_500, 0, 'weigeren kan'],
    [18_100, 0, 'weigeren kan'],
    [18_101, 0, 'erboven'],
    [19_600, 0, 'erboven'],
    [10_500, 7_600, 'weigeren kan'],
    [10_500, 7_601, 'erboven'],
  ])('V-I5: Heuvelstad, kosten %i en eerder %i: %s', (kosten, eerder, uitkomst) => {
    expect(drempel(kosten, eerder)).toEqual({ soort: 'getoetst', drempel: { uitkomst, drempelbedrag: 18_100 } });
  });

  it('naar eerdere kosten wordt alleen gevraagd als de kosten van nu niet boven de drempel uitkomen', () => {
    expect(drempel(10_500, null)).toMatchObject({ drempel: { uitkomst: 'eerdere kosten nodig' } });
    expect(drempel(19_600, null)).toMatchObject({ drempel: { uitkomst: 'erboven' } });
  });

  it('een eigen, lager drempelbedrag gaat voor', () => {
    expect(drempel(10_500, 0, [...HEUVELSTAD, rij('eigen drempelbedrag', 10_000)])).toMatchObject({
      drempel: { uitkomst: 'erboven', drempelbedrag: 10_000 },
    });
  });
});
