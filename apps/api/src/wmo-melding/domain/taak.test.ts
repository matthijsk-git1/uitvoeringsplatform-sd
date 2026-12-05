import { describe, expect, it } from 'vitest';
import { alsTaaksoort, taakVan } from './taak.js';

describe('taken bij een melding (ADR-0029; besluiten-briefing-d.md punt 16)', () => {
  const open = { id: 't-1', soort: 'correctieverzoek', correctieverzoek: 'CV-1', afgehandeld: null } as const;

  it('een open taak hoort bij de consulent aan wie de melding nu is toegewezen', () => {
    expect(taakVan(open, 'C-15')).toEqual({
      id: 't-1',
      soort: 'correctieverzoek',
      correctieverzoek: 'CV-1',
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

  it('een onbekende soort uit de database is een fout', () => {
    expect(alsTaaksoort('overdracht')).toBe('overdracht');
    expect(alsTaaksoort('mogelijke dubbele persoon')).toBe('mogelijke dubbele persoon');
    expect(() => alsTaaksoort('afstemverzoek')).toThrow('Onbekende taaksoort');
  });
});
