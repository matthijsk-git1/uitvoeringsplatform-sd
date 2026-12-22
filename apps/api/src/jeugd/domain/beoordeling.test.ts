import { describe, expect, it } from 'vitest';
import {
  type Beoordeling,
  LEGE_BEOORDELING,
  MAX_ONDERDEEL,
  MAX_VERANTWOORDELIJKE,
  ontbreektInBeoordeling,
  toetsBeoordeling,
} from './beoordeling.js';

// R-042 De beoordeling (docs/context/jeugd/regels.md), met de concept-case V-J12. Verzonnen inhoud.
const VOL: Beoordeling = {
  hulpvraag: 'Kai slaapt slecht',
  problemen: 'Spanning thuis en op school',
  nodigeHulp: 'Een uur per week, een half jaar',
  eigenMogelijkheden: 'Oma helpt op woensdag',
  andereWet: 'Geen',
  betrokkenheidKind: 'Kai vertelde het zelf in een gesprek',
  verantwoordelijke: 'jeugd- en gezinsprofessional',
};

describe('R-042 wat er nog ontbreekt', () => {
  it('V-J12: zonder betrokkenheid van het kind ontbreekt precies "betrokkenheid van het kind"', () => {
    expect(ontbreektInBeoordeling({ ...VOL, betrokkenheidKind: ' ' })).toEqual(['betrokkenheid van het kind']);
    expect(ontbreektInBeoordeling({ ...VOL, betrokkenheidKind: 'Niet betrokken: te jong' })).toEqual([]);
  });

  it('een lege beoordeling mist alles, in de volgorde van het onderzoek (B-063)', () => {
    expect(ontbreektInBeoordeling(LEGE_BEOORDELING)).toEqual([
      'hulpvraag',
      'problemen',
      'nodige hulp naar aard en omvang',
      'eigen mogelijkheden van gezin en netwerk',
      'andere wet',
      'betrokkenheid van het kind',
      'verantwoordelijke',
    ]);
  });
});

describe('R-042 wat er mag worden opgeslagen', () => {
  it('onvolledig mag; spaties eromheen vallen weg', () => {
    expect(toetsBeoordeling({ ...LEGE_BEOORDELING, hulpvraag: '  x ' })).toEqual({
      geldig: true,
      beoordeling: { ...LEGE_BEOORDELING, hulpvraag: 'x' },
    });
  });

  it.each([
    [{ problemen: 'x'.repeat(MAX_ONDERDEEL + 1) }, 'tekst te lang'],
    [{ verantwoordelijke: 'x'.repeat(MAX_VERANTWOORDELIJKE + 1) }, 'verantwoordelijke te lang'],
    [{ verantwoordelijke: 'jeugdprofessional 100000001' }, 'verantwoordelijke met een nummer'],
    [{ verantwoordelijke: 'jeugdprofessional ٣' }, 'verantwoordelijke met een nummer'],
  ])('%j wordt geweigerd met "%s"', (anders, fout) => {
    expect(toetsBeoordeling({ ...VOL, ...anders })).toEqual({ geldig: false, fout });
  });

  it('precies de grens mag', () => {
    const grens = {
      ...VOL,
      problemen: 'x'.repeat(MAX_ONDERDEEL),
      verantwoordelijke: 'x'.repeat(MAX_VERANTWOORDELIJKE),
    };
    expect(toetsBeoordeling(grens)).toMatchObject({ geldig: true });
  });
});
