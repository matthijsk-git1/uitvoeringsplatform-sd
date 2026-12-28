import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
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

  it('wijst op het persoonlijk plan, in elk geval tot en met het einde van de plangelegenheid (lid 2)', () => {
    const { persoonlijkPlan, bronnen } = bevestigOntvangst(kalenderdatum('2026-11-20'));

    expect(persoonlijkPlan).toEqual({
      totEnMet: '2026-11-27',
      uitleg:
        'U kunt een persoonlijk plan indienen, in elk geval tot en met 27 november 2026. Dat plan wordt bij het onderzoek betrokken (Wmo 2015, art. 2.3.2 lid 2).',
    });
    expect(bronnen).toEqual(['B-001', 'B-006']);
  });

  it('zonder verschuiving alleen B-001; een verschoven plandatum noemt alleen de nieuwe datum, zonder reden', () => {
    const bevestiging = bevestigOntvangst(kalenderdatum('2026-11-02'));

    expect(bevestiging.onderzoek.einddatum).toBe('2026-12-14');
    expect(bevestiging.persoonlijkPlan.totEnMet).toBe('2026-11-09');
    expect(bevestiging.bronnen).toEqual(['B-001']);
    expect(bevestigOntvangst(kalenderdatum('2026-11-21')).persoonlijkPlan.uitleg).toContain(
      'in elk geval tot en met 30 november 2026.',
    );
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
