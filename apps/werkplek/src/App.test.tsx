import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import { teamleider } from './voorbeelden/ik';
import { werkvoorraadMetEenMelding } from './voorbeelden/werkvoorraad';

// De wissel tussen de schermen: welk scherm bij welke rol en welk adres. Wat een scherm zelf toont en doet,
// staat in de test van dat scherm (`*Scherm.test.tsx`).

const bff = gebruikNepBff();

describe('ingelogd als teamleider', () => {
  it('nog geen werkvoorraad voor deze rol, en geen verzoek naar de werkvoorraad', async () => {
    bff.ingelogd(teamleider);
    render(<App />);

    expect(await screen.findByText(/Voor teamleiders is er nog geen werkvoorraad/)).toBeDefined();
    expect(bff.verzoeken.some((v) => v.pad.startsWith('/api/werkvoorraad'))).toBe(false);
  });
});

describe('een melding openen', () => {
  it('vanuit de werkvoorraad: het ID is een link naar de melding', async () => {
    bff.ingelogd();
    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraadMetEenMelding);
    render(<App />);

    expect((await screen.findByRole('link', { name: 'M-3' })).getAttribute('href')).toBe('/meldingen/M-3');
  });
});
