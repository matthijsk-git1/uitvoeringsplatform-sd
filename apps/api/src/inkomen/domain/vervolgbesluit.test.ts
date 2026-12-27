import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { centen } from './centen.js';
import { BESLUITTEKST_VELDEN, isVervolgkern, isZelfdeKern, MAX_MOTIVERING } from './inkomensbesluit.js';
import type { Vervolg } from './vervolg.js';
import { schrijfVervolgbesluit, vervolgbesluitfout, vervolgkern } from './vervolgbesluit.js';

// R-068 en R-070 Het besluit na een toekenning (docs/context/inkomen/regels.md; V-I8, V-I18). Synthetisch.

const VERVOLG: Vervolg = {
  toegekend: centen(42_400),
  eigenBijdrageToen: centen(42_400),
  eigenBijdrageNu: centen(19_600),
  bijstandNu: centen(19_600),
  verschil: centen(22_800),
  teruggekregen: centen(22_800),
  eerderBesloten: centen(0),
  hoogstens: centen(22_800),
  draagkrachtVrij: centen(0),
};
const schrijf = (bedrag: number | null, anders: Partial<Vervolg> = {}) => {
  const vervolg = { ...VERVOLG, ...anders };
  return schrijfVervolgbesluit({
    gemeente: 'Vlietdorp',
    aanvraagdatum: kalenderdatum('2027-02-08'),
    kern: vervolgkern(bedrag === null ? null : centen(bedrag), vervolg.hoogstens),
    motivering: ' Nora kreeg het geld terug. ',
    vervolg,
    eerste: { kenmerk: 'B-2027-000001', dagtekening: kalenderdatum('2027-03-01') },
    ondertekening: { functie: 'teammanager Inkomen', mandaatbesluit: 'Mandaatbesluit 2027' },
  });
};

describe('wat de consulent kan kiezen', () => {
  const fout = (bedrag: number | null, motivering = 'Gewogen') =>
    vervolgbesluitfout({ bedrag: bedrag === null ? null : centen(bedrag), motivering }, centen(22_800));

  it('V-I8: een bedrag tot en met het meeste dat terug te vorderen is, of niets terugvorderen', () => {
    for (const bedrag of [1, 10_000, 22_800, null]) expect(fout(bedrag)).toBeNull();
    for (const bedrag of [0, 22_801]) expect(fout(bedrag)).toBe('bedrag past niet');
    expect(fout(null, 'x'.repeat(MAX_MOTIVERING + 1))).toBe('motivering te lang');
  });

  it('een andere keuze of een andere grens is een ander besluit', () => {
    const terug = vervolgkern(centen(100), centen(200));
    expect(isVervolgkern(terug)).toBe(true);
    expect(isVervolgkern({ soort: 'toekenning', bedrag: centen(100) })).toBe(false);
    expect(isZelfdeKern(terug, vervolgkern(centen(100), centen(200)))).toBe(true);
    for (const ander of [vervolgkern(centen(99), centen(200)), vervolgkern(centen(100), centen(300))]) {
      expect(isZelfdeKern(terug, ander)).toBe(false);
    }
    const afzien = vervolgkern(null, centen(200));
    expect(isZelfdeKern(afzien, terug)).toBe(false);
    expect(isZelfdeKern(afzien, vervolgkern(null, centen(200)))).toBe(true);
    expect(isZelfdeKern(afzien, vervolgkern(null, centen(300)))).toBe(false);
  });
});

describe('de brief', () => {
  it('V-I8: noemt het bedrag, het verschil in stappen, de termijn, het eerste besluit en hoe bezwaar kan', () => {
    const brief = schrijf(22_800);
    expect(Object.keys(brief).sort()).toEqual([...BESLUITTEKST_VELDEN].sort());
    expect(brief).toMatchObject({
      besluit: 'Wij vorderen € 228,00 terug van de bijzondere bijstand die u kreeg op uw aanvraag van 8 februari 2027.',
      motivering: 'Nora kreeg het geld terug.',
      wettelijkVoorschrift: 'Participatiewet, art. 58 lid 2 onder f en lid 8',
      namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager Inkomen',
    });
    expect(brief.berekening.map((b) => b.uitkomst)).toEqual([
      '€ 424,00',
      '€ 196,00',
      '€ 424,00',
      '€ 196,00',
      '€ 228,00',
      '€ 228,00',
      '€ 228,00',
    ]);
    expect(brief.uitleg.join(' ')).toMatch(/€ 228,00 binnen zes weken .*art\. 4:87.*1 maart 2027.*B-2027-000001/);
    expect(brief.rechtsmiddelen).toContain('binnen zes weken');
  });

  it('J14: ook afzien is een brief met een bezwaarclausule, zonder een bedrag om te betalen', () => {
    const brief = schrijf(null);
    expect(brief.besluit).toMatch(/^Wij vorderen niets terug/);
    expect(brief.uitleg.join(' ')).toContain('U hoeft niets terug te betalen.');
    expect(brief.uitleg.join(' ')).not.toContain('4:87');
    expect(brief.rechtsmiddelen).toContain('bezwaar');
  });

  it('V-I18: noemt ook waar de gemeente al eerder over besloot', () => {
    const brief = schrijf(5_000, { eerderBesloten: centen(22_800), hoogstens: centen(5_000) });
    expect(brief.berekening.map((b) => b.stap)).toContain('Daarover besloten wij al eerder');
  });
});
