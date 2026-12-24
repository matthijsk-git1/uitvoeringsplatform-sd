import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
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
