import { describe, expect, it } from 'vitest';
import { toetsTeamoverdracht } from './ander-team.js';
import { TEAMOVERDRACHTREDENEN } from './reden.js';

// R-010 (Wmo) en R-041 (Jeugd): een zaak met een reden naar een ander team van hetzelfde domein (AUD-017).
const zuid = { id: 'T-V2', heeftTeamleider: true };

describe('een zaak naar een ander team (R-010, R-041)', () => {
  it.each(TEAMOVERDRACHTREDENEN.filter((r) => r !== 'anders'))('de reden "%s" is genoeg', (reden) => {
    expect(toetsTeamoverdracht('T-V1', zuid, { reden })).toEqual({ geldig: true, reden, toelichting: null });
  });

  it('bij "anders" is een toelichting verplicht; spaties eromheen gaan eraf', () => {
    expect(toetsTeamoverdracht('T-V1', zuid, { reden: 'anders' })).toEqual({
      geldig: false,
      fout: 'toelichting ontbreekt',
    });
    expect(toetsTeamoverdracht('T-V1', zuid, { reden: 'anders', toelichting: ' Zoals afgesproken ' })).toEqual({
      geldig: true,
      reden: 'anders',
      toelichting: 'Zoals afgesproken',
    });
  });

  it.each([
    ['geen reden', {}, 'reden ontbreekt'],
    ['een reden van herverdelen die hier niet past', { reden: 'afwezig' }, 'onbekende reden'],
    ['een toelichting van 501 tekens', { reden: 'anders', toelichting: 'x'.repeat(501) }, 'toelichting te lang'],
  ])('%s: een invoerfout', (_omschrijving, invoer, fout) => {
    expect(toetsTeamoverdracht('T-V1', zuid, invoer)).toEqual({ geldig: false, fout });
  });

  it('naar het team waar de zaak al ligt: er verandert niets, dus een invoerfout', () => {
    expect(toetsTeamoverdracht('T-V1', { id: 'T-V1', heeftTeamleider: true }, { reden: 'te hoge belasting' })).toEqual({
      geldig: false,
      fout: 'zaak ligt al bij dit team',
    });
  });

  it('naar een team zonder teamleider: daar kan niemand de zaak zien of verdelen', () => {
    expect(toetsTeamoverdracht('T-V1', { id: 'T-V2', heeftTeamleider: false }, { reden: 'te hoge belasting' })).toEqual(
      { geldig: false, fout: 'team zonder teamleider' },
    );
  });
});
