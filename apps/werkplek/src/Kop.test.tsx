import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import { teamleider } from './voorbeelden/ik';
import { nieuweMelding } from './voorbeelden/melding';
import { werkvoorraad } from './voorbeelden/werkvoorraad';

// De kop en de doelbalk op elk scherm na het inloggen. Wat een scherm zelf toont, staat in de test van dat scherm.

const bff = gebruikNepBff();

const kop = async () => within(await screen.findByRole('banner'));

describe('de kop van de consulent', () => {
  beforeEach(() => {
    bff.ingelogd();
    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraad);
    bff.routes['GET /api/meldingen/M-3'] = ok(nieuweMelding);
  });

  it('op de werkvoorraad: gemeente, "Werkplek Wmo", de link naar de werkvoorraad als huidig scherm, en uitloggen', async () => {
    render(<App />);

    const k = await kop();
    expect(k.getByText('Vlietdorp · Werkplek Wmo')).toBeDefined();
    expect(k.getByText('Proof of concept: alleen verzonnen gegevens.')).toBeDefined();
    const navigatie = within(k.getByRole('navigation', { name: 'Werkplek' }));
    expect(navigatie.getAllByRole('link').map((l) => l.textContent)).toEqual([
      'Werkvoorraad',
      'Contactmoment vastleggen',
    ]);
    expect(navigatie.getByRole('link', { name: 'Werkvoorraad' }).getAttribute('aria-current')).toBe('page');
    expect(k.getByRole('button', { name: 'Uitloggen' })).toBeDefined();
  });

  it('op de zaak: de werkvoorraad is een link terug, met de peildatum, niet het huidige scherm', async () => {
    window.history.replaceState({}, '', '/meldingen/M-3?peildatum=2026-11-16');
    render(<App />);

    const link = (await kop()).getByRole('link', { name: 'Werkvoorraad' });
    expect(link.getAttribute('href')).toBe('/?peildatum=2026-11-16');
    expect(link.hasAttribute('aria-current')).toBe(false);
  });

  it('uitloggen staat alleen in de kop', async () => {
    render(<App />);

    await screen.findByRole('table', { name: /Werkvoorraad/ });
    expect(screen.getAllByRole('button', { name: 'Uitloggen' })).toHaveLength(1);
    expect(within(screen.getByRole('main')).queryByRole('button', { name: 'Uitloggen' })).toBeNull();
  });

  it('uitloggen: POST met de CSRF-header en dan naar de uitlog-URL', async () => {
    bff.routes['POST /auth/uitloggen'] = () => ({
      status: 200,
      lichaam: { uitlogUrl: 'http://127.0.0.1:8080/realms/vlietdorp/logout' },
    });
    const naar = vi.fn();
    render(<App navigeer={naar} />);

    fireEvent.click((await kop()).getByRole('button', { name: 'Uitloggen' }));

    await vi.waitFor(() => expect(naar).toHaveBeenCalledWith('http://127.0.0.1:8080/realms/vlietdorp/logout'));
    expect(bff.verzoeken.find((v) => v.pad === '/auth/uitloggen')?.headers.get('x-werkplek')).toBe('1');
  });
});

describe('de doelbalk', () => {
  beforeEach(() => {
    bff.ingelogd();
    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraad);
    bff.routes['GET /api/meldingen/M-3'] = ok(nieuweMelding);
  });

  it('op de werkvoorraad: het doel onderzoek en dat de raadpleging in de audittrail komt', async () => {
    render(<App />);

    const balk = await screen.findByText(/^Doel: onderzoek\./);
    expect(balk.closest('p')?.textContent).toBe(
      'Doel: onderzoek. Je ziet de meldingen die aan jou zijn toegewezen, voor het onderzoek na de melding ' +
        '(Wmo 2015, art. 5.1.1 lid 1). Deze raadpleging komt met dit doel in de audittrail.',
    );
  });

  it('op de zaak: het doel onderzoek, ook als de melding niet gevonden is (die poging staat ook in de audit)', async () => {
    window.history.replaceState({}, '', '/meldingen/M-2');
    render(<App />);

    await screen.findByRole('alert');
    expect(screen.getByText(/^Doel: onderzoek\./).closest('p')?.textContent).toContain(
      'Je ziet wat je nodig hebt voor het onderzoek na deze melding',
    );
  });

  it('is geen live-gebied: geen status en geen alert naast die van het scherm', async () => {
    window.history.replaceState({}, '', '/meldingen/M-3');
    render(<App />);

    await screen.findByRole('region', { name: 'Termijnen' });
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('een adres dat niet bestaat: wel de kop, geen doelbalk en geen verzoek naar de API', async () => {
    window.history.replaceState({}, '', '/bestaat/niet');
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Pagina niet gevonden' })).toBeDefined();
    expect(screen.getByRole('banner')).toBeDefined();
    expect(screen.queryByText(/Doel:/)).toBeNull();
    expect(bff.verzoeken.some((v) => v.pad.startsWith('/api/'))).toBe(false);
  });
});

describe('de kop van de teamleider', () => {
  it('gemeente en uitloggen, geen links naar schermen voor de consulent en geen doelbalk', async () => {
    bff.ingelogd(teamleider);
    render(<App />);

    const k = await kop();
    expect(k.getByText('Vlietdorp · Werkplek Wmo')).toBeDefined();
    expect(k.queryByRole('navigation')).toBeNull();
    expect(k.getByRole('button', { name: 'Uitloggen' })).toBeDefined();
    expect(screen.queryByText(/Doel:/)).toBeNull();
  });
});

describe('zonder sessie', () => {
  it('geen kop', async () => {
    render(<App />);

    await screen.findByRole('heading', { level: 1, name: 'Werkplek Wmo' });
    expect(screen.queryByRole('banner')).toBeNull();
  });
});
