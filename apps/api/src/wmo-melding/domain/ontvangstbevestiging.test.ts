import { describe, expect, it } from 'vitest';
import { kalenderdatum } from './kalenderdatum.js';
import { bevestigOntvangst } from './ontvangstbevestiging.js';

describe('R-008 ontvangstbevestiging', () => {
  it('noemt de uiterste datum van het onderzoek volgens R-001 (GC-001)', () => {
    const bevestiging = bevestigOntvangst(kalenderdatum('2026-11-02'));

    expect(bevestiging.regel).toBe('R-008');
    expect(bevestiging.meldingsdatum).toBe('2026-11-02');
    expect(bevestiging.onderzoek).toEqual({
      einddatum: '2026-12-14',
      uitleg:
        'Het onderzoek moet uiterlijk op 14 december 2026 klaar zijn: zes weken na de melding van 2 november 2026 (Wmo 2015, art. 2.3.2).',
    });
    expect(bevestiging.bronnen).toEqual(['B-001']);
  });

  it('wijst op het persoonlijk plan binnen zeven dagen, zonder datum (lid 2; telling open)', () => {
    const { persoonlijkPlan } = bevestigOntvangst(kalenderdatum('2026-10-20'));

    expect(persoonlijkPlan.dagenNaMelding).toBe(7);
    expect(persoonlijkPlan.uitleg).toContain('binnen 7 dagen na uw melding');
    expect(persoonlijkPlan.uitleg).toContain('art. 2.3.2 lid 2');
    expect(persoonlijkPlan.uitleg).not.toMatch(/\d{1,2} (oktober|november)/);
  });

  it('wijst cliënt en mantelzorger op gratis cliëntondersteuning (lid 3)', () => {
    const { cliëntondersteuning } = bevestigOntvangst(kalenderdatum('2026-10-20'));

    expect(cliëntondersteuning.uitleg).toContain('mantelzorger');
    expect(cliëntondersteuning.uitleg).toContain('gratis');
    expect(cliëntondersteuning.uitleg).toContain('art. 2.3.2 lid 3');
  });

  it('een einde dat door de Algemene termijnenwet schuift, noemt ook B-006 (GC-002)', () => {
    const bevestiging = bevestigOntvangst(kalenderdatum('2026-11-07'));

    expect(bevestiging.onderzoek.einddatum).toBe('2026-12-21');
    expect(bevestiging.bronnen).toEqual(['B-001', 'B-006']);
  });
});
