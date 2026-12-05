import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff } from './test/nep-bff';
import { eigenMeldingen, geenMeldingen } from './voorbeelden/eigen-meldingen';

// Mijn zaken (`/`): de eigen meldingen.

const bff = gebruikNepBff();

describe('mijn zaken (P3)', () => {
  beforeEach(() => bff.ingelogd());

  it('de eigen meldingen met status en uiterste datum, en een link naar melden', async () => {
    bff.routes['GET /api/portaal/meldingen'] = () => ({ status: 200, lichaam: eigenMeldingen });
    render(<App />);

    const lijst = await screen.findByRole('list', { name: 'Uw meldingen' });
    const links = within(lijst).getAllByRole('link');
    expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['Melding van 7 november 2026', '/meldingen/M-2'],
      ['Melding van 20 oktober 2026', '/meldingen/M-1'],
    ]);
    expect(within(lijst).getByText('in behandeling')).toBeTruthy();
    expect(within(lijst).getByText('1 december 2026')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Een nieuwe melding doen' }).getAttribute('href')).toBe('/melden');
  });

  it('nog geen meldingen', async () => {
    bff.routes['GET /api/portaal/meldingen'] = () => ({ status: 200, lichaam: geenMeldingen });
    render(<App />);

    expect(await screen.findByText('U heeft nog geen meldingen.')).toBeTruthy();
  });
});
