import { describe, expect, it } from 'vitest';
import { oordeelOpnieuwVersturen } from './opnieuw-versturen.js';

// R-033 (concept-cases GC-168 en GC-169 in docs/context/wmo-aanvraag/golden-cases/).
describe('R-033 opnieuw versturen vanuit een open taak', () => {
  it('GC-168: het bericht van de taak is afgekeurd en het laatste van de toewijzing: een nieuw bericht', () => {
    expect(oordeelOpnieuwVersturen([{ id: 'UB-1', retour: 'afgekeurd' }], 'UB-1')).toBe('nieuw bericht');
  });

  it('na uitblijven (geen retourbericht) gaat het net zo', () => {
    expect(oordeelOpnieuwVersturen([{ id: 'UB-1', retour: null }], 'UB-1')).toBe('nieuw bericht');
  });

  it('er is al een later bericht van dezelfde toewijzing: geen tweede erbij (OP080)', () => {
    const berichten = [
      { id: 'UB-1', retour: 'afgekeurd' as const },
      { id: 'UB-2', retour: null },
    ];
    expect(oordeelOpnieuwVersturen(berichten, 'UB-1')).toBe('al een bericht onderweg');
  });

  it('na uitblijven kwam er toch een goedkeuring: niets meer te versturen', () => {
    expect(oordeelOpnieuwVersturen([{ id: 'UB-1', retour: 'goedgekeurd' }], 'UB-1')).toBe('intussen goedgekeurd');
  });

  it('een taak over een bericht dat niet bij de toewijzing hoort: geen nieuw bericht', () => {
    expect(oordeelOpnieuwVersturen([], 'UB-1')).toBe('al een bericht onderweg');
  });
});
