import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { haalEigenMeldingen } from './bff';
import { gebruikNepBff } from './test/nep-bff';
import { geenMeldingen } from './voorbeelden/eigen-meldingen';

// De kop van het portaal: uitloggen. En wat de inwoner ziet als een adres niet bestaat of een scherm vastloopt (AUD-094).

vi.mock('./RaadplegingenScherm', () => ({
  RaadplegingenScherm: () => {
    throw new Error('synthetische fout bij het tekenen');
  },
}));

const bff = gebruikNepBff();

describe('mijn zaken (P3)', () => {
  beforeEach(() => bff.ingelogd());

  it('uitloggen: met de CSRF-header, daarna naar de uitlog-URL van de realm', async () => {
    bff.routes['GET /api/portaal/meldingen'] = () => ({ status: 200, lichaam: geenMeldingen });
    bff.routes['POST /auth/uitloggen'] = () => ({ status: 200, lichaam: { uitlogUrl: 'http://kc/logout' } });
    const navigeer = vi.fn();
    render(<App navigeer={navigeer} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Uitloggen' }));

    await vi.waitFor(() => expect(navigeer).toHaveBeenCalledWith('http://kc/logout'));
    expect(bff.verzoeken.find((v) => v.pad === '/auth/uitloggen')?.headers.get('X-Werkplek')).toBe('1');
  });
});

describe('een verkeerd adres of een vastgelopen scherm (AUD-094)', () => {
  beforeEach(() => bff.ingelogd());
  afterEach(() => window.history.replaceState({}, '', '/'));

  it.each(['/bestaat/niet', '/meldingen/%E0'])('%s: niet gevonden, met een weg terug', async (adres) => {
    window.history.replaceState({}, '', adres);
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Pagina niet gevonden' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Naar Mijn zaken' }).getAttribute('href')).toBe('/');
    expect(bff.verzoeken.some((v) => v.pad.startsWith('/api/'))).toBe(false);
  });

  it('een scherm dat vastloopt: uitleg en een weg terug, en uitloggen kan nog', async () => {
    const consolefout = vi.spyOn(console, 'error').mockImplementation(() => {});
    window.history.replaceState({}, '', '/raadplegingen');
    render(<App />);

    const uitleg = await screen.findByRole('alert');
    expect(uitleg.textContent).toContain('Deze pagina kan nu niet worden getoond.');
    expect(uitleg.textContent).not.toContain('synthetische fout');
    expect(screen.getByRole('link', { name: 'Naar Mijn zaken' }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('button', { name: 'Uitloggen' })).toBeDefined();
    consolefout.mockRestore();
  });
});

describe('een verlopen sessie (AUD-064)', () => {
  afterEach(() => window.history.replaceState({}, '', '/'));

  it('elk scherm zegt het op dezelfde plek, met opnieuw inloggen in een nieuw tabblad; lukt een verzoek weer, dan is het weg', async () => {
    bff.ingelogd();
    bff.routes['GET /api/portaal/meldingen'] = () => ({ status: 401 });
    render(<App />);

    const uitleg = await screen.findByText(/Uw sessie is verlopen/);
    expect(uitleg.closest('[aria-live]')).not.toBeNull();
    const link = within(uitleg).getByRole('link', { name: /log opnieuw in in een nieuw tabblad/ });
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener');

    bff.routes['GET /api/portaal/meldingen'] = () => ({ status: 200, lichaam: geenMeldingen });
    await haalEigenMeldingen();
    await waitFor(() => expect(screen.queryByText(/sessie is verlopen/)).toBeNull());
  });

  it('geen toegang (403) is geen verlopen sessie', async () => {
    bff.ingelogd();
    bff.routes['GET /api/portaal/meldingen'] = () => ({ status: 403 });
    render(<App />);

    await screen.findAllByRole('alert');
    expect(screen.queryByText(/sessie is verlopen/)).toBeNull();
  });

  it('een adres openen zonder sessie: het startscherm zegt dat inloggen eerst nodig is', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1');
    render(<App />);

    expect((await screen.findByText(/niet ingelogd, of uw sessie is verlopen/)).textContent).toContain(
      'Open daarna deze link opnieuw.',
    );
  });

  it('elk verzoek aan de API gaat langs de bewaking van de sessie', () => {
    // De sessie zelf (`/auth/…`) hoort er niet bij: daar betekent een 401 dat er geen sessie is.
    const bron = import.meta.glob<string>('./**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });
    const zonder = Object.entries(bron).flatMap(([pad, tekst]) =>
      pad.includes('.test.') || pad === './sessie.ts'
        ? []
        : [...tekst.matchAll(/\bfetch\((?!'\/auth\/)/g)].map(() => pad),
    );
    expect(Object.keys(bron).length).toBeGreaterThan(20);
    expect(zonder).toEqual([]);
  });
});
