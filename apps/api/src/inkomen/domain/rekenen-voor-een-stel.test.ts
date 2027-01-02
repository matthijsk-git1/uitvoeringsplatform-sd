import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { berekenAanvraag, type Bijstandsberekening, type Bijstandsinvoer, rekenNa } from './bijstandsberekening.js';
import { legBerekeningUit } from './berekeningsuitleg.js';
import { centen } from './centen.js';
import { type PeriodeVanPersonen, verdeelPerioden } from './draagkrachtperiode.js';
import { kiesParameters, type Parameterrij } from './parameters.js';
import { HEUVELSTAD, VLIETDORP } from './parameters.testhulp.js';

// R-099 Rekenen voor een stel (docs/context/inkomen/regels.md; ADR-0056). V-I40 staat in docs/context/inkomen/wacht-op-plan/.

const FEBRUARI = kalenderdatum('2027-02-08');

const invoer = (anders: Partial<Bijstandsinvoer> = {}): Bijstandsinvoer => ({
  noodzakelijkeKosten: centen(49_600),
  maandinkomen: centen(250_000),
  vermogen: { bovenDeGrens: false, getoondeGrens: centen(1_653_000) },
  andereKosten: [],
  eerdereKosten: null,
  verlaging: null,
  ...anders,
});

function bereken(
  anders: Partial<Bijstandsinvoer> = {},
  rijen: readonly Parameterrij[] = VLIETDORP,
  perioden: readonly PeriodeVanPersonen[] = [],
): Bijstandsberekening {
  const poging = berekenAanvraag(invoer(anders), FEBRUARI, rijen, perioden, { huishouden: 'gehuwden' });
  if (poging.soort !== 'berekend') throw new Error(`Niet berekend: ${poging.soort}`);
  return poging.berekening;
}

const periode = (personen: readonly string[], over: Partial<PeriodeVanPersonen> = {}): PeriodeVanPersonen => ({
  personen,
  begin: kalenderdatum('2026-11-01'),
  einde: kalenderdatum('2027-10-31'),
  vaststelling: 1,
  bedrag: centen(10_586),
  verbruik: [{ aanvraag: 'IA-1', bedrag: centen(4_000), herkomst: null }],
  ...over,
});

describe('rekenen voor een stel (R-099)', () => {
  it('V-I40: het gezamenlijke inkomen tegen de norm voor gehuwden', () => {
    expect(bereken()).toMatchObject({
      regels: '2027-01-01, gehuwden, uitgave 1',
      // 120% van € 2.068,63 is € 2.482,356. Daarboven € 17,644; de helft daarvan over twaalf maanden is € 105,864.
      stappen: {
        vrijgesteldInkomenInTienduizendsten: 2_482_356_000,
        inkomenDaarbovenInTienduizendsten: 17_644_000,
        uitInkomenVoorAfronden: '10586.4',
      },
      draagkracht: 10_586,
      zelfTeDragen: 10_586,
      bijstand: 39_014,
    });
  });

  it('V-I40: met de norm voor een alleenstaande zou er niets overblijven', () => {
    const alleen = berekenAanvraag(
      invoer({ vermogen: { bovenDeGrens: false, getoondeGrens: centen(826_500) } }),
      FEBRUARI,
      VLIETDORP,
    );
    expect(alleen).toMatchObject({ berekening: { regels: '2027-01-01, uitgave 1', bijstand: 0 } });
  });

  it('het gezamenlijke vermogen boven de grens voor gehuwden telt helemaal', () => {
    expect(
      bereken({ maandinkomen: centen(206_863), vermogen: { bovenDeGrens: true, bedrag: centen(1_660_000) } }),
    ).toMatchObject({ stappen: { uitVermogen: 7_000, uitInkomen: 0 }, draagkracht: 7_000 });
  });

  it('wie alleen de lagere grens zag, moet de vraag over het vermogen niet opnieuw beantwoorden; wie een hogere zag wel', () => {
    const met = (grens: number) =>
      berekenAanvraag(
        invoer({ vermogen: { bovenDeGrens: false, getoondeGrens: centen(grens) } }),
        FEBRUARI,
        VLIETDORP,
        [],
        { huishouden: 'gehuwden' },
      ).soort;
    expect(met(826_500)).toBe('berekend');
    expect(met(1_653_001)).toBe('vermogen opnieuw vragen');
  });

  it('het drempelbedrag is voor een stel hetzelfde', () => {
    expect(bereken({ noodzakelijkeKosten: centen(18_101) }, HEUVELSTAD).drempel).toEqual({
      uitkomst: 'erboven',
      drempelbedrag: 18_100,
    });
  });

  it('een bewaarde berekening geeft later hetzelfde', () => {
    const berekening = bereken();
    expect(rekenNa(berekening, FEBRUARI)).toEqual(berekening);
  });

  it('elk huishouden mist alleen zijn eigen norm', () => {
    const zonder = VLIETDORP.filter((r) => r.naam !== 'norm gehuwden');
    expect(kiesParameters(zonder, FEBRUARI).soort).toBe('compleet');
    expect(kiesParameters(zonder, FEBRUARI, 'gehuwden')).toMatchObject({
      soort: 'ontbreekt',
      namen: ['norm gehuwden'],
    });
    const zonderAlleen = VLIETDORP.filter((r) => r.naam !== 'norm alleenstaande');
    expect(kiesParameters(zonderAlleen, FEBRUARI, 'gehuwden').soort).toBe('compleet');
  });
});

describe('de draagkracht van een stel (R-099)', () => {
  it('wat de een verbruikte, is ook voor de ander verbruikt', () => {
    const { eigen, andere } = verdeelPerioden([periode(['P-A', 'P-B'])], ['P-B', 'P-A']);
    expect(andere).toEqual([]);
    expect(bereken({}, VLIETDORP, eigen)).toMatchObject({ draagkrachtNogOver: 6_586, bijstand: 43_014 });
  });

  it.each([
    ['van een van beiden alleen', ['P-A'], ['P-A', 'P-B']],
    ['met een ander', ['P-A', 'P-C'], ['P-A', 'P-B']],
    ['met de vroegere partner, en nu alleen', ['P-A', 'P-B'], ['P-A']],
  ])('loopt er een periode %s, dan rekent het systeem niet', (_, vanWie, nu) => {
    const { eigen, andere } = verdeelPerioden([periode(vanWie)], nu);
    expect(eigen).toEqual([]);
    expect(berekenAanvraag(invoer(), FEBRUARI, VLIETDORP, eigen, { huishouden: 'gehuwden', andere })).toEqual({
      soort: 'andere draagkrachtperiode',
    });
  });

  it('een periode die voorbij is, houdt niets tegen', () => {
    const voorbij = periode(['P-A'], { begin: kalenderdatum('2026-02-01'), einde: kalenderdatum('2027-01-31') });
    const { eigen, andere } = verdeelPerioden([voorbij], ['P-A', 'P-B']);
    expect(berekenAanvraag(invoer(), FEBRUARI, VLIETDORP, eigen, { huishouden: 'gehuwden', andere }).soort).toBe(
      'berekend',
    );
  });

  it('een oude aanvraag telt binnen de periode van het stel; wat een van beiden daarna alleen begon, houdt haar niet tegen', () => {
    const van = (personen: string[], begin: string, einde: string) =>
      periode(personen, { begin: kalenderdatum(begin), einde: kalenderdatum(einde) });
    const poging = (...perioden: PeriodeVanPersonen[]) => {
      const { eigen, andere } = verdeelPerioden(perioden, ['P-A', 'P-B']);
      return berekenAanvraag(invoer(), FEBRUARI, VLIETDORP, eigen, { huishouden: 'gehuwden', andere });
    };
    const samen = van(['P-A', 'P-B'], '2027-01-01', '2027-12-31');
    expect(poging(samen, van(['P-A'], '2028-01-01', '2028-12-31'))).toMatchObject({
      berekening: { periode: { begin: '2027-01-01', einde: '2027-12-31' } },
    });
    // Zonder periode samen zou de nieuwe die van later wel raken.
    expect(poging(van(['P-A'], '2028-01-01', '2028-12-31')).soort).toBe('andere draagkrachtperiode');
    // Op de dag van aanvraag liep er nog een alleen, en pas daarna begon die samen.
    const alleen = van(['P-A'], '2026-06-01', '2027-05-31');
    expect(poging(alleen, van(['P-A', 'P-B'], '2027-06-01', '2028-05-31')).soort).toBe('andere draagkrachtperiode');
  });
});

describe('de uitleg voor een stel (R-067)', () => {
  it('zegt dat inkomen en vermogen van beiden samen zijn', () => {
    expect(legBerekeningUit(bereken(), false)).toEqual([
      { stap: 'Het inkomen per maand van u en uw partner samen', uitkomst: '€ 2.500,00' },
      { stap: 'Dit deel telt niet mee: 120% van de bijstandsnorm van € 2.068,63', uitkomst: '€ 2.482,356' },
      { stap: 'Wat u en uw partner samen daarboven hebben', uitkomst: '€ 17,644' },
      {
        stap: 'Wat u en uw partner samen uit dat inkomen kunnen betalen: 50% daarvan, over 12 maanden',
        uitkomst: '€ 105,86',
      },
      {
        stap: 'Wat u en uw partner samen uit het vermogen kunnen betalen: alles boven € 16.530,00',
        uitkomst: '€ 0,00',
      },
      { stap: 'Samen, voor 1 februari 2027 tot en met 31 januari 2028', uitkomst: '€ 105,86' },
      { stap: 'Uw eigen bijdrage voor de advocaat', uitkomst: '€ 496,00' },
      { stap: 'Dit deel betaalt u zelf', uitkomst: '€ 105,86' },
      { stap: 'Dit blijft over', uitkomst: '€ 390,14' },
    ]);
  });
});
