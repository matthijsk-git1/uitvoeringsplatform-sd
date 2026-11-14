import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import { nieuweMelding } from './voorbeelden/melding';

const bff = gebruikNepBff();

describe('een melding openen', () => {
  beforeEach(() => {
    bff.ingelogd();
    bff.routes['GET /api/meldingen/M-3'] = ok(nieuweMelding);
  });

  it('de pagina van een melding toont termijn, uitleg, status en de knop oppakken', async () => {
    window.history.replaceState({}, '', '/meldingen/M-3?peildatum=2026-11-16');
    render(<App />);

    expect(await screen.findByText('let op, nog 7 dagen')).toBeDefined();
    expect(screen.getByRole('heading', { level: 1, name: 'Melding M-3' })).toBeDefined();
    expect(screen.getByText(/zes weken na de melding van 12 oktober 2026/)).toBeDefined();
    expect(screen.getByText('nieuw')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Oppakken melding M-3' })).toBeDefined();
    expect(bff.verzoeken.find((v) => v.pad.startsWith('/api/meldingen/'))?.pad).toBe(
      '/api/meldingen/M-3?peildatum=2026-11-16',
    );
    expect(screen.getByRole('link', { name: 'Terug naar de werkvoorraad' }).getAttribute('href')).toBe(
      '/?peildatum=2026-11-16',
    );
  });

  it('oppakken op de pagina van de melding: daarna in behandeling', async () => {
    let opgepakt = false;
    bff.routes['POST /api/meldingen/M-3/oppakken'] = () => {
      opgepakt = true;
      return { status: 200, lichaam: { id: 'M-3', status: 'in behandeling' } };
    };
    bff.routes['GET /api/meldingen/M-3'] = () => ({
      status: 200,
      lichaam: { ...nieuweMelding, status: opgepakt ? 'in behandeling' : 'nieuw' },
    });
    window.history.replaceState({}, '', '/meldingen/M-3');
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Oppakken melding M-3' }));

    expect((await screen.findByRole('status')).textContent).toContain('Melding M-3 is opgepakt');
    expect(await screen.findByText('in behandeling')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Oppakken melding M-3' })).toBeNull();
  });

  it('een melding die niet bestaat of niet aan jou is toegewezen: niet gevonden', async () => {
    window.history.replaceState({}, '', '/meldingen/M-2');
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain('Deze melding is niet gevonden');
    expect(screen.queryByRole('button', { name: /Oppakken/ })).toBeNull();
  });
});
