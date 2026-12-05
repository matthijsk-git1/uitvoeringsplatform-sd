import { cleanup, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { inloggenBij } from './Startscherm';
import { gebruikNepBff } from './test/nep-bff';

// Het startscherm, zonder sessie.

gebruikNepBff();

describe('startscherm (niet ingelogd)', () => {
  it('toont de gemeenten als links naar het inloggen bij die gemeente', async () => {
    render(<App />);

    const links = await screen.findAllByRole('link', { name: /^Inloggen bij / });
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/auth/inloggen/vlietdorp', '/auth/inloggen/heuvelstad']);
    expect(screen.queryByRole('button', { name: 'Uitloggen' })).toBeNull();
  });

  it('na een geweigerde inlog (geen inwoner): een eigen melding', async () => {
    window.history.replaceState({}, '', '/?inloggen=geweigerd');
    render(<App />);

    expect((await screen.findByRole('status')).textContent).toContain('Het portaal is voor inwoners');
  });

  it('na een mislukte inlog: een melding', async () => {
    window.history.replaceState({}, '', '/?inloggen=mislukt');
    render(<App />);

    expect((await screen.findByRole('status')).textContent).toContain('Inloggen is niet gelukt');
  });
});

// De link uit de kennisgeving (`/berichten/:id`) zonder sessie: het startscherm geeft het bericht mee bij het
// inloggen, zodat de inwoner daarna bij dat bericht uitkomt (Awb art. 2:10 lid 2; ADR-0031, aanvulling 2026-12-05,
// V1). De BFF toetst het ID en bouwt het adres zelf (KG12).
const inloglinks = async () =>
  (await screen.findAllByRole('link', { name: /^Inloggen bij / })).map((l) => l.getAttribute('href'));

describe('inloggen vanaf de link uit de kennisgeving', () => {
  it('op /berichten/:id gaat het bericht mee bij het inloggen', async () => {
    window.history.replaceState({}, '', '/berichten/B-2f9c0d3e');
    render(<App />);

    expect(await inloglinks()).toEqual([
      '/auth/inloggen/vlietdorp?bericht=B-2f9c0d3e',
      '/auth/inloggen/heuvelstad?bericht=B-2f9c0d3e',
    ]);
  });

  it('op een andere pagina gaat er niets mee', async () => {
    for (const pad of ['/', '/berichten', '/meldingen/M-1']) {
      window.history.replaceState({}, '', pad);
      render(<App />);
      expect(await inloglinks()).toEqual(['/auth/inloggen/vlietdorp', '/auth/inloggen/heuvelstad']);
      cleanup();
    }
  });

  it('het ID is gecodeerd: een vreemd teken komt niet als eigen parameter mee', () => {
    expect(inloggenBij('vlietdorp', 'B-1&x=y')).toBe('/auth/inloggen/vlietdorp?bericht=B-1%26x%3Dy');
    expect(inloggenBij('vlietdorp')).toBe('/auth/inloggen/vlietdorp');
  });
});
