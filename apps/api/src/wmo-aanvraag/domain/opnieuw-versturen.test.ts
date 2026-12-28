import { describe, expect, it } from 'vitest';
import { oordeelOpnieuwVersturen, toetsRedenNietOpnieuwVersturen } from './opnieuw-versturen.js';

// R-033 (concept-cases GC-168 en GC-169 in docs/context/wmo-aanvraag/golden-cases/).
describe('R-033 opnieuw versturen vanuit een open taak', () => {
  it('GC-168: het bericht van de taak is afgekeurd en het laatste van de toewijzing: een nieuw bericht', () => {
    expect(oordeelOpnieuwVersturen([{ id: 'UB-1', retour: 'afgekeurd' }], { bericht: 'UB-1' })).toBe('nieuw bericht');
  });

  it('na uitblijven (geen retourbericht) gaat het net zo', () => {
    expect(oordeelOpnieuwVersturen([{ id: 'UB-1', retour: null }], { bericht: 'UB-1' })).toBe('nieuw bericht');
  });

  it('er is al een later bericht van dezelfde toewijzing: geen tweede erbij (OP080)', () => {
    const berichten = [
      { id: 'UB-1', retour: 'afgekeurd' as const },
      { id: 'UB-2', retour: null },
    ];
    expect(oordeelOpnieuwVersturen(berichten, { bericht: 'UB-1' })).toBe('al een bericht onderweg');
  });

  it('na uitblijven kwam er toch een goedkeuring: niets meer te versturen', () => {
    expect(oordeelOpnieuwVersturen([{ id: 'UB-1', retour: 'goedgekeurd' }], { bericht: 'UB-1' })).toBe(
      'intussen goedgekeurd',
    );
  });

  it('een taak niet verzonden: pas als de aanbieder antwoordde (R-032)', () => {
    const taak = { bericht: 'UB-1', aanleiding: 'niet verzonden' as const };
    expect(oordeelOpnieuwVersturen([{ id: 'UB-1', retour: null }], taak)).toBe('bericht nog niet verzonden');
    expect(oordeelOpnieuwVersturen([{ id: 'UB-1', retour: 'afgekeurd' }], taak)).toBe('nieuw bericht');
    expect(oordeelOpnieuwVersturen([{ id: 'UB-1', retour: 'goedgekeurd' }], taak)).toBe('intussen goedgekeurd');
  });

  it('een taak over een bericht dat niet bij de toewijzing hoort: geen nieuw bericht', () => {
    expect(oordeelOpnieuwVersturen([], { bericht: 'UB-1' })).toBe('al een bericht onderweg');
  });
});

describe('R-033 afhandelen zonder opnieuw te versturen: de reden', () => {
  it('een reden wordt bewaard zonder de spaties eromheen', () => {
    expect(toetsRedenNietOpnieuwVersturen('  Synthetische reden: de zorg is anders geregeld. ')).toEqual({
      reden: 'Synthetische reden: de zorg is anders geregeld.',
    });
  });

  it.each([undefined, null, '', '   ', '\n\t'])('zonder reden (%j): reden ontbreekt', (reden) => {
    expect(toetsRedenNietOpnieuwVersturen(reden)).toEqual({ fout: 'reden ontbreekt' });
  });

  it('500 tekens mag, 501 niet', () => {
    expect(toetsRedenNietOpnieuwVersturen('a'.repeat(500))).toEqual({ reden: 'a'.repeat(500) });
    expect(toetsRedenNietOpnieuwVersturen('a'.repeat(501))).toEqual({ fout: 'reden te lang' });
  });
});
