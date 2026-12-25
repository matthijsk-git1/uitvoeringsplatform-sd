import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { INTREKWEGEN, toetsIntrekking } from './intrekking.js';

// Wat er bij het intrekken van een aanvraag wordt vastgelegd, voor elk domein gelijk (ADR-0045).
const FEITEN = { aanvraagdatum: kalenderdatum('2027-02-08'), vandaag: kalenderdatum('2027-02-10') };

describe('de dag en de manier van intrekken', () => {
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
