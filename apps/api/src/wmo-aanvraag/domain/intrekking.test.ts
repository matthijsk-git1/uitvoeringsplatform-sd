import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bevestigIntrekking, INTREKKINGSBEVESTIGING_VELDEN, INTREKWEGEN, toetsIntrekking } from './intrekking.js';

// R-048 Een aanvraag intrekken (docs/context/wmo-aanvraag/regels.md; ADR-0045).
const FEITEN = { aanvraagdatum: kalenderdatum('2027-02-08'), vandaag: kalenderdatum('2027-02-10') };

describe('R-048 de dag en de manier', () => {
  it.each(INTREKWEGEN)('per %s, op elke dag van de aanvraag tot en met vandaag', (weg) => {
    for (const dag of ['2027-02-08', '2027-02-09', ' 2027-02-10 ']) {
      expect(toetsIntrekking({ dag, weg }, FEITEN)).toEqual({
        geldig: true,
        intrekking: { ingetrokkenOp: dag.trim(), weg },
      });
    }
  });

  it.each([
    [{ dag: '2027-02-09', weg: 'portaal' }, 'onbekende manier van intrekken'],
    [{ dag: '2027-02-09' }, 'onbekende manier van intrekken'],
    [{ weg: 'brief' }, 'dag van intrekken is geen datum'],
    [{ dag: '9 februari', weg: 'brief' }, 'dag van intrekken is geen datum'],
    [{ dag: '2027-02-30', weg: 'brief' }, 'dag van intrekken is geen datum'],
    [{ dag: '2027-02-11', weg: 'brief' }, 'dag van intrekken in de toekomst'],
    [{ dag: '2027-02-07', weg: 'brief' }, 'dag van intrekken voor de aanvraag'],
  ])('%o: %s', (invoer, fout) => {
    expect(toetsIntrekking(invoer, FEITEN)).toEqual({ geldig: false, fout });
  });
});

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
