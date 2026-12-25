import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff } from './test/nep-bff';
import {
  raadplegingen,
  raadplegingenBijEenMeldingNamens,
  raadplegingenMetBesluit,
  raadplegingenMetVerstrekking,
} from './voorbeelden/raadplegingen';

// Wie zag mijn gegevens (`/raadplegingen`, R-024, ADR-0036): per dag de rol, bekeken of vastgelegd, het aantal en het
// doel; geen naam, ID of tijdstip. De API beslist wat er staat (WZ3 tot en met WZ7, WZ10); het scherm toont het.

const bff = gebruikNepBff();
const LIJST = 'GET /api/portaal/raadplegingen';

function opRaadplegingen() {
  window.history.replaceState({}, '', '/raadplegingen');
  render(<App />);
}

describe('wie zag mijn gegevens (P5, R-024)', () => {
  beforeEach(() => bff.ingelogd());

  it('per dag de datum, de rol, wat er gebeurde met het aantal keer, het doel en de melding (WZ1, WZ2, WZ9)', async () => {
    bff.routes[LIJST] = () => ({ status: 200, lichaam: raadplegingen });
    opRaadplegingen();

    const lijst = await screen.findByRole('list', { name: 'Wie uw gegevens zag' });
    const regels = within(lijst).getAllByRole('listitem');
    expect(regels).toHaveLength(raadplegingen.length);

    const eerste = regels[0] as HTMLElement;
    expect(within(eerste).getByRole('heading', { level: 2, name: '18 november 2026' })).toBeTruthy();
    expect(eerste.textContent).toContain('Consulent Wmo');
    expect(eerste.textContent).toContain('Bekeken, 2 keer');
    expect(eerste.textContent).toContain('het onderzoek naar uw situatie');
    expect(eerste.textContent).toContain('Uw melding van 20 oktober 2026');

    // Een regel zonder melding (koppelen) heeft geen "Bij".
    const laatste = regels.at(-1) as HTMLElement;
    expect(laatste.textContent).toContain('Automatisch');
    expect(laatste.textContent).toContain('Vastgelegd, 1 keer');
    expect(within(laatste).queryByText('Bij')).toBeNull();
    expect(bff.verzoeken.filter((v) => v.pad === '/api/portaal/raadplegingen')).toHaveLength(1);
  });

  it('bij een melding namens: de persoon die namens u meldde, zonder naam (WZ10)', async () => {
    bff.routes[LIJST] = () => ({ status: 200, lichaam: raadplegingenBijEenMeldingNamens });
    opRaadplegingen();

    expect(await screen.findByText('De persoon die namens u meldde')).toBeTruthy();
    expect(screen.getByText('een melding namens u doen')).toBeTruthy();
  });

  it('na een besluit: wie het controleerde en wie het nam, in gewone taal en zonder naam (R-029, R-030)', async () => {
    bff.routes[LIJST] = () => ({ status: 200, lichaam: raadplegingenMetBesluit });
    opRaadplegingen();

    const lijst = await screen.findByRole('list', { name: 'Wie uw gegevens zag' });
    expect(within(lijst).getByText('Medewerker die het besluit neemt')).toBeTruthy();
    expect(within(lijst).getByText('Medewerker die het besluit controleert')).toBeTruthy();
    expect(within(lijst).getByText(/het besluit op uw aanvraag nemen/)).toBeTruthy();
    expect(within(lijst).getByText(/het besluit op uw aanvraag controleren/)).toBeTruthy();
  });

  it('GC-170: de verstrekking aan de aanbieder: automatisch, met de naam van de aanbieder en het doel (R-031)', async () => {
    bff.routes[LIJST] = () => ({ status: 200, lichaam: raadplegingenMetVerstrekking });
    opRaadplegingen();

    const lijst = await screen.findByRole('list', { name: 'Wie uw gegevens zag' });
    const eerste = within(lijst).getAllByRole('listitem')[0];
    if (eerste === undefined) throw new Error('Geen regel in de lijst');
    expect(within(eerste).getByText('Automatisch')).toBeTruthy();
    expect(within(eerste).getByText('Verstrekt aan Aanbieder Vlietdorp (synthetisch), 1 keer')).toBeTruthy();
    expect(within(eerste).getByText(/aan de zorgaanbieder geven die de voorziening levert/)).toBeTruthy();
    // De toewijzing vastleggen noemt de aanbieder niet.
    const tweede = within(lijst).getAllByRole('listitem')[1];
    if (tweede === undefined) throw new Error('Geen tweede regel in de lijst');
    expect(within(tweede).getByText('Vastgelegd, 1 keer')).toBeTruthy();
  });

  it('wat er niet staat: namen, de eigen handelingen en de reservekopieën (WZ1, WZ5, WZ7)', async () => {
    bff.routes[LIJST] = () => ({ status: 200, lichaam: raadplegingen });
    opRaadplegingen();

    await screen.findByRole('list', { name: 'Wie uw gegevens zag' });
    expect(screen.getByText(/Namen van medewerkers staan hier niet\./)).toBeTruthy();
    expect(screen.getByText(/Wat u zelf in het portaal deed, staat hier ook niet\./)).toBeTruthy();
    expect(
      screen.getByText('De gemeente maakt reservekopieën van alle gegevens; die staan ook niet in deze lijst.'),
    ).toBeTruthy();
    expect(screen.getByText('Klopt er iets niet? Neem contact op met de gemeente.')).toBeTruthy();
  });

  it('zegt ronduit dat jeugdhulp er niet in staat, ook bij een lege lijst (AUD-035)', async () => {
    bff.routes[LIJST] = () => ({ status: 200, lichaam: [] });
    opRaadplegingen();

    await screen.findByText('Er staat nog niets in de lijst.');
    expect(
      screen.getByText('Wie een aanvraag voor jeugdhulp bekeek of behandelde, staat niet in deze lijst.'),
    ).toBeTruthy();
    expect(screen.queryByText(/nog niet volledig/)).toBeNull();
  });

  it('een lege lijst', async () => {
    bff.routes[LIJST] = () => ({ status: 200, lichaam: [] });
    opRaadplegingen();

    expect(await screen.findByText('Er staat nog niets in de lijst.')).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Wie uw gegevens zag' })).toBeNull();
  });

  it('kon niet worden opgehaald: een melding, en geen lijst', async () => {
    bff.routes[LIJST] = () => ({ status: 500 });
    opRaadplegingen();

    expect((await screen.findByRole('alert')).textContent).toContain('De lijst kon niet worden opgehaald.');
    expect(screen.queryByRole('list', { name: 'Wie uw gegevens zag' })).toBeNull();
  });

  it('een rol die het portaal niet kent, is een fout en geen lege regel', async () => {
    bff.routes[LIJST] = () => ({ status: 200, lichaam: [{ ...raadplegingen[0], rol: 'onbekend' }] });
    opRaadplegingen();

    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  it('mijn zaken heeft een link naar het scherm', async () => {
    window.history.replaceState({}, '', '/');
    bff.routes['GET /api/portaal/meldingen'] = () => ({ status: 200, lichaam: [] });
    render(<App />);

    const link = await screen.findByRole('link', { name: 'Wie zag mijn gegevens' });
    expect(link.getAttribute('href')).toBe('/raadplegingen');
  });
});
