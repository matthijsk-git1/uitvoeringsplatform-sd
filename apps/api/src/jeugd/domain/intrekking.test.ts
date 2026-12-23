import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bevestigJeugdintrekking, JEUGDINTREKKINGSBEVESTIGING_VELDEN, redenNietIntrekken } from './intrekking.js';

// R-049 Een aanvraag jeugdhulp intrekken (docs/context/jeugd/regels.md; ADR-0045, aanvulling Jeugd).
describe('R-049 wie kan intrekken', () => {
  it.each([
    ['bevoegd', false, null],
    ['bevoegd', true, 'andere ouder heeft ook het gezag'],
    ['niet bevoegd', false, 'aanvrager niet bevoegd'],
    ['bron niet bereikbaar', false, 'gezagsbron niet bereikbaar'],
  ] as const)('%s, andere ouder met gezag %s: %s', (uitkomst, andereOuderNodig, reden) => {
    expect(redenNietIntrekken({ uitkomst, andereOuderNodig })).toBe(reden);
  });
});

describe('R-049 de bevestiging', () => {
  it('noemt wat is ingetrokken, voor wie, wanneer en hoe, en zegt niets over bezwaar of over een reden', () => {
    const over = { aanvraagdatum: kalenderdatum('2027-02-08'), voorziening: 'jeugdhulp ambulant', kind: 'Kai' };
    const bevestiging = bevestigJeugdintrekking(
      { ingetrokkenOp: kalenderdatum('2027-03-12'), weg: 'telefoon' },
      over,
      kalenderdatum('2027-03-15'),
    );
    expect(Object.keys(bevestiging).sort()).toEqual([...JEUGDINTREKKINGSBEVESTIGING_VELDEN].sort());
    expect(bevestiging).toMatchObject({
      ...over,
      dagtekening: '2027-03-15',
      ingetrokkenOp: '2027-03-12',
      weg: 'telefoon',
    });
    expect(bevestiging.gevolg).toContain('geen besluit');
    expect(bevestiging.daarna).toContain('opnieuw een aanvraag');
    expect(JSON.stringify(bevestiging)).not.toMatch(/bezwaar|reden/i);
  });
});
