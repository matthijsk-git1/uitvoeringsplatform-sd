// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { isOpen, pastBijBetaling, standInWoorden, toonRekeningnummer, werkBij } from './betaalwerk';
import type { Betaling } from './bff/bijstandsbetaling';
import { betalingen } from './voorbeelden/bijstandsbetalingen';

// Wat er met een betaling moet gebeuren (R-069 van inkomen). Of iets mag, toetst de API.

const [nora] = betalingen.betalingen.filter((b) => b.naam.startsWith('Nora'));
const met = (anders: Partial<Betaling>): Betaling => ({ ...nora!, ...anders });

describe('wat er nodig is', () => {
  it.each<[string, Partial<Betaling>, string]>([
    ['klaargezet', {}, 'vrijgeven'],
    ['klaargezet, zelf betrokken', { houdtTegen: 'eigen zaak' }, 'ander'],
    ['klaargezet, zonder besluit na een herstel', { uiterlijk: null }, 'besluit weg'],
    ['vrijgegeven', { stand: 'vrijgegeven' }, 'financieel systeem'],
    ['aangenomen', { stand: 'aangenomen' }, 'financieel systeem'],
    ['onbekend, nog navragen', { stand: 'onbekend' }, 'financieel systeem'],
    ['onbekend bij het financiële systeem', { stand: 'onbekend', opnieuwVanaf: '2027-03-02' }, 'opnieuw aanbieden'],
    ['onbekend, zelf betrokken', { stand: 'onbekend', opnieuwVanaf: '2027-03-02', houdtTegen: 'eigen zaak' }, 'ander'],
    ['geweigerd om iets anders', { stand: 'geweigerd', weigerreden: 'anders', afTeHandelen: true }, 'afhandelen'],
    ['geweigerd om het rekeningnummer', { stand: 'geweigerd', weigerreden: 'rekeningnummer' }, 'consulent'],
    ['teruggeboekt', { stand: 'teruggeboekt' }, 'consulent'],
    ['geweigerd, zonder besluit na een herstel', { stand: 'geweigerd', uiterlijk: null }, 'besluit weg'],
  ])('%s', (_wat, anders, werk) => {
    expect(werkBij(met(anders))).toBe(werk);
  });

  it('wat is uitgevoerd of buiten het systeem betaald, hoort niet meer in de lijst', () => {
    expect([met({}), met({ stand: 'uitgevoerd' }), met({ stand: 'buiten het systeem betaald' })].map(isOpen)).toEqual([
      true,
      false,
      false,
    ]);
  });
});

it('toont een rekeningnummer per vier tekens, en zegt waarom het financiële systeem weigerde', () => {
  expect(toonRekeningnummer('NL91ABNA0417164300').replaceAll('\u00A0', ' ')).toBe('NL91 ABNA 0417 1643 00');
  expect(standInWoorden({ stand: 'geweigerd', weigerreden: 'kenmerk bekend' })).toMatch(/kent dit kenmerk al/);
  expect(standInWoorden({ stand: 'geweigerd', weigerreden: null })).toBe('geweigerd');
});

it.each([
  ['nora', true],
  ['NL91 abna 0417', true],
  ['0a1b2c3d0000', true],
  ['', true],
  ['Kees', false],
])('zoeken op "%s": %s', (term, past) => {
  expect(pastBijBetaling(nora!, term)).toBe(past);
});
