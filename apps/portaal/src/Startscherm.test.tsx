import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { inloggenBij } from './Startscherm';
import { gemeenten } from './voorbeelden/gemeenten';

// De link uit de kennisgeving (`/berichten/:id`) zonder sessie: het startscherm geeft het bericht mee bij het
// inloggen, zodat de inwoner daarna bij dat bericht uitkomt (Awb art. 2:10 lid 2; ADR-0031, aanvulling 2026-12-05,
// V1). De BFF toetst het ID en bouwt het adres zelf (KG12).
beforeEach(() => {
  vi.stubGlobal('fetch', async (pad: string) => {
    if (pad === '/auth/ik') return new Response(null, { status: 401 });
    if (pad === '/auth/gemeenten') {
      return new Response(JSON.stringify(gemeenten), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response(null, { status: 404 });
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState({}, '', '/');
});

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
