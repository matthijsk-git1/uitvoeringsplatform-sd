import { describe, expect, it } from 'vitest';
import { openTaken } from './taken.js';

// R-039 en R-040 De open taken van een aanvraag: afgeleid, nooit opgeslagen (ADR-0029).
const zaak = { andereOuderNodig: true, laatsteUitkomst: undefined, leeftijd: 10 } as const;

describe('de open taken van een aanvraag', () => {
  it.each(['bezwaar', 'niet bereikt'] as const)('%s: de taak andere ouder', (laatsteUitkomst) => {
    expect(openTaken({ ...zaak, laatsteUitkomst })).toEqual(['andere ouder']);
  });

  it('geen bezwaar, nog niets vastgelegd, of nu één ouder met gezag: geen taak', () => {
    expect(openTaken({ ...zaak, laatsteUitkomst: 'geen bezwaar gebleken' })).toEqual([]);
    expect(openTaken(zaak)).toEqual([]);
    expect(openTaken({ ...zaak, andereOuderNodig: false, laatsteUitkomst: 'bezwaar' })).toEqual([]);
  });

  it('wordt het kind twaalf, dan een taak; zonder geboortedatum niet', () => {
    expect(openTaken({ ...zaak, leeftijd: 11 })).toEqual([]);
    expect(openTaken({ ...zaak, leeftijd: 12, laatsteUitkomst: 'bezwaar' })).toEqual([
      'andere ouder',
      'kind twaalf geworden',
    ]);
    expect(openTaken({ ...zaak, leeftijd: null })).toEqual([]);
  });
});
