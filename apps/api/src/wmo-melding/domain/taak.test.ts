import { describe, expect, it } from 'vitest';
import { alsRetourtaak, alsTaaksoort, taakVan, zonderVervallenOverdracht } from './taak.js';

describe('taken bij een melding (ADR-0029; besluiten-briefing-d.md punt 16)', () => {
  const open = { id: 't-1', soort: 'correctieverzoek', correctieverzoek: 'CV-1', afgehandeld: null } as const;

  it('een open taak hoort bij de consulent aan wie de melding nu is toegewezen', () => {
    expect(taakVan(open, 'C-15')).toEqual({
      id: 't-1',
      soort: 'correctieverzoek',
      correctieverzoek: 'CV-1',
      retourbericht: null,
      status: 'open',
      eigenaar: 'C-15',
    });
    // Na herverdelen of overdragen gaat de open taak vanzelf mee.
    expect(taakVan(open, 'C-16').eigenaar).toBe('C-16');
  });

  it('een afgehandelde taak hoort bij wie haar afhandelde, ook na herverdelen', () => {
    const af = { ...open, afgehandeld: { door: 'C-15', tijdstip: '2026-10-30T10:00:00.000Z' } };
    expect(taakVan(af, 'C-16')).toMatchObject({ status: 'afgehandeld', eigenaar: 'C-15' });
  });

  it('alleen de laatste overdracht is open; een oudere vervalt, een afgehandelde blijft staan (R-010, AUD-067)', () => {
    const af = { door: 'C-15', tijdstip: '2026-10-30T10:00:00.000Z' };
    const taak = (id: string, soort: 'overdracht' | 'correctieverzoek', afgehandeld: typeof af | null = null) => ({
      id,
      soort,
      afgehandeld,
    });
    const over = (...taken: ReturnType<typeof taak>[]) => zonderVervallenOverdracht(taken).map((t) => t.id);

    expect(over(taak('1', 'overdracht'), taak('2', 'correctieverzoek'), taak('3', 'overdracht'))).toEqual(['2', '3']);
    expect(over(taak('1', 'overdracht', af), taak('2', 'overdracht'), taak('3', 'overdracht'))).toEqual(['1', '3']);
    // Is de laatste afgehandeld, dan komt een oudere niet terug.
    expect(over(taak('1', 'overdracht'), taak('2', 'overdracht', af))).toEqual(['2']);
    expect(over()).toEqual([]);
  });

  it('een onbekende soort uit de database is een fout', () => {
    expect(alsTaaksoort('overdracht')).toBe('overdracht');
    expect(alsTaaksoort('mogelijke dubbele persoon')).toBe('mogelijke dubbele persoon');
    expect(() => alsTaaksoort('afstemverzoek')).toThrow('Onbekende taaksoort');
  });

  it('R-032: een taak retourbericht noemt de aanleiding en de retourcodes, en volgt de toewijzing van de melding (GC-166)', () => {
    const taak = {
      id: 't-2',
      soort: 'retourbericht',
      correctieverzoek: null,
      retourbericht: { aanleiding: 'afgekeurd', retourcodes: ['0001'] },
      afgehandeld: null,
    } as const;

    expect(taakVan(taak, 'C-15')).toMatchObject({
      soort: 'retourbericht',
      retourbericht: { aanleiding: 'afgekeurd', retourcodes: ['0001'] },
      eigenaar: 'C-15',
    });
    expect(taakVan(taak, 'C-16').eigenaar).toBe('C-16');
  });

  it('R-032: de aanleiding uit de opslag: afgekeurd met de codes, uitgebleven zonder; anders geen retourtaak', () => {
    expect(alsRetourtaak('afgekeurd', ['0001'])).toEqual({ aanleiding: 'afgekeurd', retourcodes: ['0001'] });
    expect(alsRetourtaak('uitgebleven', null)).toEqual({ aanleiding: 'uitgebleven', retourcodes: [] });
    expect(alsRetourtaak(null, null)).toBeNull();
    expect(alsRetourtaak('iets anders', [])).toBeNull();
  });
});
