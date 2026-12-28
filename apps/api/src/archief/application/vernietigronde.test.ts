import { describe, expect, it } from 'vitest';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { opVolgorde, type Rondeverslag, voegSamen } from './vernietigronde.js';

// R-036 De ronde die elk domein gelijk doet (ADR-0041, aanvulling 2026-12-27). De ronde zelf staat in vernietigen.test.ts, van archief en van inkomen.

const vlietdorp = 'vlietdorp' as GemeenteId;
const verslag = (over: Partial<Rondeverslag>): Rondeverslag => ({
  gemeente: vlietdorp,
  uitgevoerd: true,
  vernietigd: [],
  geweigerd: [],
  bezet: [],
  uitgesteld: 0,
  documenten: 0,
  personen: 0,
  ...over,
});

describe('een ronde langs de domeinen', () => {
  it('zaken met een akkoord gaan voor, en geen zaak staat er twee keer', () => {
    expect(opVolgorde(['B', 'A', 'B'], ['D', 'A', 'C', 'C'])).toEqual(['A', 'B', 'C', 'D']);
    expect(opVolgorde([], [])).toEqual([]);
  });

  it('één verslag over beide domeinen: de lijsten achter elkaar, de aantallen opgeteld', () => {
    const geweigerd = [{ zaak: 'IA-2', reden: 'geen akkoord', zonderTeamleider: true }];
    expect(
      voegSamen([
        verslag({ vernietigd: ['M-1'], uitgesteld: 1, documenten: 2, personen: 1 }),
        verslag({ vernietigd: ['IA-1'], geweigerd, bezet: ['IA-3'], uitgesteld: 2, documenten: 3 }),
      ]),
    ).toEqual(
      verslag({
        vernietigd: ['M-1', 'IA-1'],
        geweigerd,
        bezet: ['IA-3'],
        uitgesteld: 3,
        documenten: 5,
        personen: 1,
      }),
    );
  });
});
