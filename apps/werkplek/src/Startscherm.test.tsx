import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff } from './test/nep-bff';

gebruikNepBff();

describe('startscherm (niet ingelogd)', () => {
  it('toont de gemeenten als links naar het inloggen bij die gemeente', async () => {
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Werkplek Wmo' })).toBeDefined();
    expect((await screen.findByRole('link', { name: 'Inloggen bij Vlietdorp' })).getAttribute('href')).toBe(
      '/auth/inloggen/vlietdorp',
    );
    expect(screen.getByRole('link', { name: 'Inloggen bij Heuvelstad' }).getAttribute('href')).toBe(
      '/auth/inloggen/heuvelstad',
    );
  });

  it('na een mislukte inlog: een melding', async () => {
    window.history.replaceState({}, '', '/?inloggen=mislukt');
    render(<App />);

    expect((await screen.findByRole('status')).textContent).toContain('Inloggen is niet gelukt');
  });

  it('na een geweigerde inlog (geen medewerker, ADR-0026): een eigen melding', async () => {
    window.history.replaceState({}, '', '/?inloggen=geweigerd');
    render(<App />);

    expect((await screen.findByRole('status')).textContent).toContain('De werkplek is voor medewerkers');
  });
});
