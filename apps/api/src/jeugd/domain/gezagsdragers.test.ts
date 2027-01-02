import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  alleBrievenGeopendOp,
  gezagHoudtTegen,
  gezagsdragersVan,
  gezagsdragerVoorBericht,
  type Gezagsvraagrij,
  laatsteAntwoord,
  stelGezagVast,
} from './gezagsdragers.js';

// R-114: wie het gezag heeft als er geen aanvrager is (GC-352).
const vraag = (id: string, anders: Partial<Gezagsvraagrij> = {}): Gezagsvraagrij => ({
  id,
  handeling: 'gezag opvragen',
  antwoord: 'gezamenlijk ouderlijk gezag',
  inOnderzoek: false,
  uitkomst: 'vastgesteld',
  ouders: ['olga', 'pim'],
  tijdstip: '2027-02-04T10:00:00.000Z',
  ...anders,
});
const STIL = { antwoord: 'bron niet bereikbaar', uitkomst: 'bron niet bereikbaar', ouders: [] } as const;

describe('R-114 het gezag vaststellen', () => {
  it.each([
    ['eenhoofdig ouderlijk gezag', 1, false, 'vastgesteld'],
    ['gezamenlijk ouderlijk gezag', 2, false, 'vastgesteld'],
    // De BRP kent een van de ouders niet.
    ['gezamenlijk ouderlijk gezag', 1, false, 'niet vastgesteld'],
    ['eenhoofdig ouderlijk gezag', 0, false, 'niet vastgesteld'],
    ['eenhoofdig ouderlijk gezag', 1, true, 'niet vastgesteld'],
    ['gezamenlijk gezag', 1, false, 'niet vastgesteld'],
    ['voogdij', 0, false, 'niet vastgesteld'],
    ['niet te bepalen', 0, false, 'niet vastgesteld'],
    ['tijdelijk geen gezag', 0, false, 'niet vastgesteld'],
    ['bron niet bereikbaar', 0, false, 'bron niet bereikbaar'],
  ] as const)('%s met %i bekende ouders (in onderzoek: %s): %s', (antwoord, ouders, inOnderzoek, uitkomst) => {
    expect(stelGezagVast({ antwoord, inOnderzoek, ouders })).toBe(uitkomst);
  });

  it('een bron die zwijgt, wist het vorige antwoord niet; een ander antwoord wel', () => {
    const eerst = vraag('1');
    expect(laatsteAntwoord([eerst, vraag('2', STIL)])).toBe(eerst);
    expect(gezagsdragersVan([eerst, vraag('2', STIL)])).toEqual(['olga', 'pim']);
    expect(
      gezagsdragersVan([eerst, vraag('2', { antwoord: 'voogdij', uitkomst: 'niet vastgesteld', ouders: [] })]),
    ).toEqual([]);
    expect(gezagsdragersVan([])).toEqual([]);
  });

  it('wat het tegenhoudt: nooit gevraagd, een bron die zwijgt, en daarna pas een blokkade', () => {
    expect(gezagHoudtTegen(undefined, true)).toBe('gezag niet vastgesteld');
    expect(gezagHoudtTegen({ uitkomst: 'bron niet bereikbaar' }, true)).toBe('gezagsbron niet bereikbaar');
    expect(gezagHoudtTegen({ uitkomst: 'niet vastgesteld' }, false)).toBe('gezag niet vastgesteld');
    expect(gezagHoudtTegen({ uitkomst: 'vastgesteld' }, true)).toBe('blokkade bij een ouder');
    expect(gezagHoudtTegen({ uitkomst: 'vastgesteld' }, false)).toBeNull();
  });
});

describe('R-114 één dag van versturen voor alle brieven', () => {
  const op = (ouder: string, dag: string) => ({ ouder, dag: kalenderdatum(dag) });

  it('telt vanaf de dag waarop de laatste ouder voor het eerst een brief kreeg', () => {
    const openingen = [op('olga', '2027-02-08'), op('pim', '2027-02-09'), op('pim', '2027-02-11')];
    expect(alleBrievenGeopendOp(['olga', 'pim'], openingen)).toBe('2027-02-09');
  });

  it('er is geen dag zolang er een brief ontbreekt of niemand vaststaat', () => {
    expect(alleBrievenGeopendOp(['olga', 'pim'], [op('olga', '2027-02-08')])).toBeNull();
    expect(alleBrievenGeopendOp([], [op('olga', '2027-02-08')])).toBeNull();
  });
});

describe('R-114 wie er als gezagsdrager met de toewijzing meegaat', () => {
  const ouders = (olga: boolean, pim: boolean) => [
    { ouder: 'olga', bijHetKind: olga },
    { ouder: 'pim', bijHetKind: pim },
  ];

  it('de ouder bij wie het kind woont, ook als de consulent een ander koos', () => {
    expect(gezagsdragerVoorBericht(ouders(false, true), null)).toBe('pim');
    expect(gezagsdragerVoorBericht(ouders(false, true), 'olga')).toBe('pim');
  });

  it('wonen ze er allebei of geen van beiden, dan kiest de consulent', () => {
    for (const samen of [true, false]) {
      expect(gezagsdragerVoorBericht(ouders(samen, samen), null)).toBeUndefined();
      expect(gezagsdragerVoorBericht(ouders(samen, samen), 'iemand anders')).toBeUndefined();
      expect(gezagsdragerVoorBericht(ouders(samen, samen), 'olga')).toBe('olga');
    }
  });

  it('bij één ouder valt er niets te kiezen', () => {
    expect(gezagsdragerVoorBericht([{ ouder: 'olga', bijHetKind: false }], null)).toBe('olga');
  });
});
