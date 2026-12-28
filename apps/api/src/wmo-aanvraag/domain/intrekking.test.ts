import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bevestigIntrekking, INTREKKINGSBEVESTIGING_VELDEN } from './intrekking.js';

// R-048 Een aanvraag intrekken (docs/context/wmo-aanvraag/regels.md; ADR-0045).
describe('R-048 de bevestiging', () => {
  it('noemt wat is ingetrokken, wanneer en hoe, en zegt niets over bezwaar of over een reden', () => {
    const bevestiging = bevestigIntrekking(
      { ingetrokkenOp: kalenderdatum('2027-02-09'), weg: 'telefoon' },
      { aanvraagdatum: kalenderdatum('2027-02-08'), voorziening: { id: 'begeleiding', naam: 'begeleiding' } },
      kalenderdatum('2027-02-10'),
    );
    expect(Object.keys(bevestiging).sort()).toEqual([...INTREKKINGSBEVESTIGING_VELDEN].sort());
    expect(bevestiging).toMatchObject({
      dagtekening: '2027-02-10',
      aanvraagdatum: '2027-02-08',
      voorziening: { id: 'begeleiding', naam: 'begeleiding' },
      ingetrokkenOp: '2027-02-09',
      weg: 'telefoon',
    });
    expect(bevestiging.gevolg).toContain('geen besluit');
    expect(bevestiging.daarna).toContain('nieuwe melding');
    expect(JSON.stringify(bevestiging)).not.toMatch(/bezwaar|reden/i);
  });
});
