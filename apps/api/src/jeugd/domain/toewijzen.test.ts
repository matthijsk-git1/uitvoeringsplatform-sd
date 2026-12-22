import { describe, expect, it } from 'vitest';
import { HERVERDEELREDENEN, opBeslisdatum, standVan, toetsToewijzing } from './toewijzen.js';

// R-041 (docs/context/jeugd/regels.md). Synthetische ID's.
describe('R-041 de stand van een aanvraag volgt uit de laatste toewijzing', () => {
  it.each([
    ['zonder toewijzing', null, 'nog niet toegewezen'],
    ['toegewezen en niet opgepakt', { nummer: 1, consulent: 'u-jasmijn', opgepakt: false }, 'toegewezen'],
    ['opgepakt', { nummer: 2, consulent: 'u-jelle', opgepakt: true }, 'in behandeling'],
  ] as const)('%s', (_omschrijving, toewijzing, stand) => {
    expect(standVan(toewijzing, null)).toBe(stand);
    expect(standVan(toewijzing, '2027-03-22T10:00:00.000Z')).toBe('gesloten');
  });
});

describe('R-041 toewijzen en herverdelen', () => {
  it('de eerste keer zonder reden', () => {
    expect(toetsToewijzing(null, { naar: 'u-jasmijn' })).toEqual({ geldig: true, reden: null, toelichting: null });
  });

  it.each([{ reden: 'afwezig' }, { toelichting: 'Synthetisch' }])('de eerste keer met %j: weigeren', (extra) => {
    expect(toetsToewijzing(null, { naar: 'u-jasmijn', ...extra })).toEqual({
      geldig: false,
      fout: 'reden hoort niet bij een eerste toewijzing',
    });
  });

  it.each(HERVERDEELREDENEN)('herverdelen met de reden %s en een toelichting', (reden) => {
    expect(toetsToewijzing('u-jasmijn', { naar: 'u-jelle', reden, toelichting: ' Synthetisch ' })).toEqual({
      geldig: true,
      reden,
      toelichting: 'Synthetisch',
    });
  });

  it.each([null, 'u-jasmijn'])('zonder consulent, nu bij %s: weigeren', (huidig) => {
    expect(toetsToewijzing(huidig, { naar: '', reden: 'afwezig' })).toEqual({
      geldig: false,
      fout: 'consulent ontbreekt',
    });
  });

  it('een lege toelichting telt niet, behalve bij anders: daar is ze verplicht', () => {
    expect(toetsToewijzing('u-jasmijn', { naar: 'u-jelle', reden: 'afwezig', toelichting: ' ' })).toEqual({
      geldig: true,
      reden: 'afwezig',
      toelichting: null,
    });
    expect(toetsToewijzing('u-jasmijn', { naar: 'u-jelle', reden: 'anders', toelichting: ' ' })).toEqual({
      geldig: false,
      fout: 'toelichting ontbreekt',
    });
  });

  it.each([
    [{ naar: 'u-jasmijn', reden: 'afwezig' }, 'nieuwe consulent is dezelfde als de huidige'],
    [{ naar: 'u-jelle' }, 'reden ontbreekt'],
    [{ naar: 'u-jelle', reden: 'zomaar' }, 'onbekende reden'],
    [{ naar: 'u-jelle', reden: 'afwezig', toelichting: 'x'.repeat(501) }, 'toelichting te lang'],
  ])('herverdelen met %j: %s', (invoer, fout) => {
    expect(toetsToewijzing('u-jasmijn', invoer)).toEqual({ geldig: false, fout });
  });
});

describe('de volgorde van een werkvoorraad', () => {
  it('de vroegste beslisdatum bovenaan, bij gelijke datum op nummer, zonder datum onderaan', () => {
    const regel = (id: string, einddatum: string | null) => ({ id, beslissing: { einddatum } });
    const regels = [
      regel('d', null),
      regel('c', '2027-04-06'),
      regel('b', '2027-04-07'),
      regel('a', '2027-04-07'),
      regel('e', null),
    ];
    expect([...regels].sort(opBeslisdatum).map((r) => r.id)).toEqual(['c', 'a', 'b', 'd', 'e']);
  });
});
