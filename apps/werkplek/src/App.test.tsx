import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import { teamleider, zonderRol } from './voorbeelden/ik';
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

describe('zonder rol', () => {
  it('op de werkvoorraad: geen tekst over teamleiders en geen verzoek naar de API', async () => {
    bff.ingelogd(zonderRol);
    render(<App />);

    expect(await screen.findByText('Voor jouw account is er nog geen werkvoorraad in deze werkplek.')).toBeDefined();
    expect(bff.verzoeken.some((v) => v.pad.startsWith('/api/'))).toBe(false);
  });
});

// Zonder rol consulent het adres van een zaak openen: de werkplek vraagt het toch, en de API beslist (ADR-0020;
// plan van aanpak, keuze 6). De nep-BFF kent `GET /api/meldingen/M-1` hier niet en geeft 404, zoals de API zonder
// toegang doet (met een auditregel `raadplegen geweigerd`).
describe.each([
  ['een teamleider', teamleider],
  ['een medewerker zonder rol', zonderRol],
])('%s opent het adres van een zaak', (_, ik) => {
  it('precies één verzoek, en na de 404 "niet gevonden", met de doelbalk en zonder gegevens', async () => {
    bff.ingelogd(ik);
    window.history.replaceState({}, '', '/meldingen/M-1');
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Deze melding is niet gevonden of niet aan jou toegewezen.',
    );
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).map((v) => v.pad)).toEqual(['/api/meldingen/M-1']);
    expect(screen.getByText('Doel: onderzoek.')).toBeDefined();
    expect(screen.queryByRole('region')).toBeNull();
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
