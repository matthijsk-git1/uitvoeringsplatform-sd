import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bepaalOnderzoekstermijn } from './onderzoekstermijn.js';
import { sorteerWerkvoorraad } from './werkvoorraad-volgorde.js';

const melding = (id: string, meldingsdatum: string) => {
  const datum = kalenderdatum(meldingsdatum);
  return { id, meldingsdatum: datum, einddatum: bepaalOnderzoekstermijn(datum).einddatum };
};

describe('R-003 volgorde van de werkvoorraad', () => {
  it('GC-009: bij gelijke einddatum beslist de meldingsdatum (M-23, M-22, M-21)', () => {
    const aangeleverd = [melding('M-21', '2026-11-16'), melding('M-22', '2026-11-13'), melding('M-23', '2026-11-09')];

    expect(sorteerWerkvoorraad(aangeleverd).map((m) => m.id)).toEqual(['M-23', 'M-22', 'M-21']);
  });

  it('specificatie: M-3 staat boven M-1', () => {
    const aangeleverd = [melding('M-1', '2026-11-02'), melding('M-3', '2026-10-12')];

    expect(sorteerWerkvoorraad(aangeleverd).map((m) => m.id)).toEqual(['M-3', 'M-1']);
  });

  it('bij gelijke einddatum en meldingsdatum beslist het melding-ID, oplopend', () => {
    const aangeleverd = [melding('M-41', '2026-11-02'), melding('M-40', '2026-11-02')];

    expect(sorteerWerkvoorraad(aangeleverd).map((m) => m.id)).toEqual(['M-40', 'M-41']);
  });

  it('wijzigt de aangeleverde lijst niet', () => {
    const aangeleverd = [melding('M-1', '2026-11-02'), melding('M-3', '2026-10-12')];

    sorteerWerkvoorraad(aangeleverd);

    expect(aangeleverd.map((m) => m.id)).toEqual(['M-1', 'M-3']);
  });
});
