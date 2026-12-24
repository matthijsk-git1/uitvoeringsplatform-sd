import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Datumcontrole, opvallendeDatums } from './Datumcontrole';

// Een typefout in het jaartal van het besluit (AUD-047; R-028 van wmo-aanvraag, R-043 van jeugd). De aanvraag is van 2027-02-08.
const bij = (ingangsdatum: string, einddatum = '') =>
  opvallendeDatums({ ingangsdatum, einddatum, aanvraagdatum: '2027-02-08' });

describe('opvallende datums', () => {
  it.each([
    ['op de dag van de aanvraag', '2027-02-08', '2027-08-31'],
    ['precies een jaar later', '2028-02-08', '2028-08-31'],
    ['precies tien jaar lang', '2027-03-01', '2037-03-01'],
    ['nog niets ingevuld', '', ''],
    ['een half getypt jaartal', '0202-03-01', '0203-03-01'],
  ])('%s: niets op te merken', (_naam, ingangsdatum, einddatum) => {
    expect(bij(ingangsdatum, einddatum)).toEqual([]);
  });

  it.each([
    ['2027-02-07', 'De ingangsdatum, 7 februari 2027, ligt vóór de aanvraag van 8 februari 2027.'],
    ['2015-01-01', 'De ingangsdatum, 1 januari 2015, ligt vóór de aanvraag van 8 februari 2027.'],
    ['2028-02-09', 'De ingangsdatum, 9 februari 2028, ligt meer dan een jaar na de aanvraag van 8 februari 2027.'],
  ])('een ingangsdatum op %s valt op', (ingangsdatum, tekst) => {
    expect(bij(ingangsdatum)).toEqual([tekst]);
  });

  it('een einddatum in 2207 valt op', () => {
    expect(bij('2027-03-01', '2207-08-31')).toEqual([
      'De einddatum, 31 augustus 2207, ligt meer dan tien jaar na de ingangsdatum.',
    ]);
  });

  it('het blok dat een schermlezer volgt staat er al voordat er iets te melden is', () => {
    const leeg = { ingangsdatum: '', einddatum: '', aanvraagdatum: '2027-02-08' };
    const { container, rerender } = render(<Datumcontrole {...leeg} />);
    const blok = container.querySelector('[aria-live="polite"]');
    expect(blok?.textContent).toBe('');
    rerender(<Datumcontrole {...leeg} ingangsdatum="2027-01-01" />);
    expect(container.querySelector('[aria-live="polite"]')).toBe(blok);
    expect(blok?.textContent).toContain('Klopt het, dan kun je gewoon opslaan.');
  });
});
