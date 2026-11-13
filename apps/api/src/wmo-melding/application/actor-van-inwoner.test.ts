import { describe, expect, it } from 'vitest';
import { actorVanInwoner, inwonerAlsObject } from './actor-van-inwoner.js';

// Wie de inwoner is in een auditregel, als actor en als object (ADR-0025, aanvullingen 2026-11-12 en 2026-11-13).
// ID's synthetisch.
const inwoner = { id: 'u-inwoner' };

describe('actorVanInwoner', () => {
  it('met een persoon: het persoons-ID, met actortype persoon', () => {
    expect(actorVanInwoner(inwoner, 'P-1')).toEqual({ actor: 'P-1', actortype: 'persoon' });
  });

  it('zonder persoon: het ID van de inlog, met actortype inlog', () => {
    expect(actorVanInwoner(inwoner, undefined)).toEqual({ actor: 'u-inwoner', actortype: 'inlog' });
  });
});

describe('inwonerAlsObject', () => {
  it('met een persoon: objecttype persoon, met het persoons-ID', () => {
    expect(inwonerAlsObject(inwoner, 'P-1')).toEqual({ objecttype: 'persoon', objectId: 'P-1' });
  });

  it('zonder persoon: objecttype inlog, met het ID van de inlog (besluit van de eigenaar, 2026-11-13)', () => {
    expect(inwonerAlsObject(inwoner, undefined)).toEqual({ objecttype: 'inlog', objectId: 'u-inwoner' });
  });
});
