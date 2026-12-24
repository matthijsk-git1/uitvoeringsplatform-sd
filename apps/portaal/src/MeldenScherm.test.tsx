import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff } from './test/nep-bff';
import { kees } from './voorbeelden/eigen-gegevens';
import { ingediend } from './voorbeelden/ingediend';

// Melden in drie stappen (`/melden`) en de ontvangstbevestiging.

const bff = gebruikNepBff();

describe('melden (P1) en de ontvangstbevestiging (P2)', () => {
  beforeEach(() => {
    bff.ingelogd();
    window.history.replaceState({}, '', '/melden');
    bff.routes['GET /api/portaal/mijn-gegevens'] = () => ({ status: 200, lichaam: kees });
    bff.routes['POST /api/portaal/meldingen'] = () => ({ status: 201, lichaam: ingediend });
  });

  const volgende = () => fireEvent.click(screen.getByRole('button', { name: 'Volgende stap' }));

  it('stap 1: de eigen gegevens uit de BRP, met de herkomst en waarom, niet te wijzigen', async () => {
    render(<App />);

    expect(await screen.findByText('Kees de Hoop')).toBeTruthy();
    expect(screen.getByText('Stap 1 van 3')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Uw gegevens');
    expect(screen.getByText(/komen uit de Basisregistratie Personen/).textContent).toContain('niet wijzigen');
    expect(screen.getByText('19 april 1967')).toBeTruthy();
    expect(screen.getByText("Groenewegje 135, 2515LR 's-Gravenhage")).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('een lege hulpvraag: een foutmelding bij het veld, en geen volgende stap', async () => {
    render(<App />);
    await screen.findByText('Kees de Hoop');
    volgende();

    volgende();

    const veld = screen.getByRole('textbox', { name: 'Waar heeft u hulp bij nodig?' });
    expect(veld.getAttribute('aria-invalid')).toBe('true');
    expect(veld.getAttribute('aria-describedby')).toContain('hulpvraag-fout');
    expect(screen.getByText('Beschrijf waar u hulp bij nodig heeft.')).toBeTruthy();
    expect(screen.getByText('Stap 2 van 3')).toBeTruthy();
  });

  it('nakijken, wijzigen en versturen: een melding voor zichzelf, met de CSRF-header en zonder BSN', async () => {
    render(<App />);
    await screen.findByText('Kees de Hoop');
    volgende();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Synthetisch: hulp bij het huishouden' } });
    volgende();

    expect(screen.getByText('Stap 3 van 3')).toBeTruthy();
    expect(screen.getByText('Synthetisch: hulp bij het huishouden')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Wijzigen uw hulpvraag' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '  Synthetisch: hulp bij het koken  ' } });
    volgende();
    expect(screen.getByText('Synthetisch: hulp bij het koken')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Melding versturen' }));

    expect(await screen.findByRole('heading', { name: 'Uw melding is ontvangen' })).toBeTruthy();
    const post = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(post?.pad).toBe('/api/portaal/meldingen');
    expect(post?.headers.get('X-Werkplek')).toBe('1');
    expect(JSON.parse(post?.lichaam ?? '')).toEqual({
      hulpvraag: 'Synthetisch: hulp bij het koken',
      melding: { voor: 'zichzelf', inzending: expect.stringMatching(/^[0-9a-f-]{36}$/) },
      instemmingPortaal: false,
    });
    expect(post?.lichaam).not.toMatch(/\b\d{9}\b/);
  });

  it('instemming met berichten via het portaal: standaard uit; alleen als de inwoner het aanvinkt (Awb 2:8)', async () => {
    render(<App />);
    await screen.findByText('Kees de Hoop');
    volgende();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Synthetisch' } });
    volgende();

    const vakje = screen.getByRole('checkbox', { name: 'Ik ontvang berichten van de gemeente via dit portaal' });
    expect((vakje as HTMLInputElement).checked).toBe(false);
    fireEvent.click(vakje);
    fireEvent.click(screen.getByRole('button', { name: 'Melding versturen' }));
    await screen.findByRole('heading', { name: 'Uw melding is ontvangen' });

    const post = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(JSON.parse(post?.lichaam ?? '')).toMatchObject({ instemmingPortaal: true });
  });

  it('de bevestiging: meldingsdatum, uiterste datum, persoonlijk plan en cliëntondersteuning (R-008)', async () => {
    render(<App />);
    await screen.findByText('Kees de Hoop');
    volgende();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Synthetisch' } });
    volgende();
    fireEvent.click(screen.getByRole('button', { name: 'Melding versturen' }));
    await screen.findByRole('heading', { name: 'Uw melding is ontvangen' });

    expect(screen.getByText('7 november 2026')).toBeTruthy();
    expect(screen.getByText('21 december 2026')).toBeTruthy();
    expect(screen.getByText('16 november 2026')).toBeTruthy();
    expect(screen.getByText(/een persoonlijk plan indienen, in elk geval tot en met 16 november 2026/)).toBeTruthy();
    expect(screen.getByText(/U en uw mantelzorger kunnen gratis hulp/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Bekijk uw melding' }).getAttribute('href')).toBe(
      `/meldingen/${ingediend.id}`,
    );
  });

  it('lukt versturen niet, dan een melding en blijft het antwoord staan', async () => {
    bff.routes['POST /api/portaal/meldingen'] = () => ({ status: 422 });
    render(<App />);
    await screen.findByText('Kees de Hoop');
    volgende();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Synthetisch' } });
    volgende();
    fireEvent.click(screen.getByRole('button', { name: 'Melding versturen' }));

    expect((await screen.findByRole('alert')).textContent).toContain('kon niet worden verstuurd');
    expect(screen.getByText('Synthetisch')).toBeTruthy();
  });

  // ADR-0033, aanvulling 2026-12-05: melden geeft bij een lock 503 met Retry-After. Er is nog geen melding, dus niet
  // "Uw melding is even bezet" maar het portaal. Niets verstuurd; de hulpvraag en de keuze blijven staan.
  it('even bezet (503): niet verstuurd, opnieuw over het aantal seconden uit Retry-After; de invoer blijft', async () => {
    bff.routes['POST /api/portaal/meldingen'] = () => ({ status: 503, headers: { 'retry-after': '2' } });
    render(<App />);
    await screen.findByText('Kees de Hoop');
    volgende();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Synthetisch' } });
    volgende();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ik ontvang berichten van de gemeente via dit portaal' }));
    fireEvent.click(screen.getByRole('button', { name: 'Melding versturen' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Het portaal is even bezet. Uw melding is niet verstuurd; probeer het over 2 seconden opnieuw.',
    );
    expect(screen.getByText('Synthetisch')).toBeTruthy();
    expect(
      screen.getByRole('checkbox', { name: 'Ik ontvang berichten van de gemeente via dit portaal' }),
    ).toHaveProperty('checked', true);
    expect(screen.queryByRole('heading', { name: 'Uw melding is ontvangen' })).toBeNull();
  });

  it('kent de BRP de inwoner niet, dan geen melding via het portaal', async () => {
    bff.routes['GET /api/portaal/mijn-gegevens'] = () => ({ status: 404 });
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain('niet gevonden in de Basisregistratie');
    expect(screen.queryByRole('button', { name: 'Volgende stap' })).toBeNull();
  });
});
