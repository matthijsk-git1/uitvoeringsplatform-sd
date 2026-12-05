import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import { teamleider } from './voorbeelden/ik';
import { geenTaken, takenVanElkeSoort } from './voorbeelden/taken';

// Mijn taken (W7) op `/taken`, in elke toestand.

const bff = gebruikNepBff();

function open(zoek = ''): void {
  window.history.replaceState({}, '', `/taken${zoek}`);
  render(<App />);
}

/** Per rij de tekst van elke cel. */
async function rijen(): Promise<string[][]> {
  const tabel = await screen.findByRole('table', { name: /^Mijn taken/ });
  return within(tabel)
    .getAllByRole('row')
    .slice(1)
    .map((r) =>
      within(r)
        .getAllByRole('cell')
        .map((c) => c.textContent ?? ''),
    );
}

beforeEach(() => {
  bff.ingelogd();
  bff.routes['GET /api/taken'] = ok(takenVanElkeSoort);
});

describe('mijn taken (ingelogd als consulent)', () => {
  it('elke taak met soort, melding, aanleiding en sinds, in de volgorde van de API', async () => {
    open();

    const gevonden = await rijen();
    expect(screen.getByRole('heading', { level: 1, name: 'Mijn taken' })).toBeDefined();
    expect(gevonden).toEqual([
      [
        'Overdracht',
        'M-1',
        'De teamleider heeft deze melding aan jou toegewezen, herverdeeld of overgedragen.',
        '12 november 2026 om 10:15',
      ],
      [
        'Mogelijke dubbele persoon',
        'M-3',
        'Een persoon zonder BSN bij deze melding lijkt op een persoon die de gemeente al kent. Beoordelen kan nog niet.',
        '13 november 2026 om 15:30',
      ],
      ['Correctieverzoek', 'M-1', 'De inwoner vraagt een correctie op het verslag.', '16 november 2026 om 09:05'],
    ]);
  });

  it('de melding is een link naar de zaak; een correctieverzoek naar het verzoek op het verslag; de peildatum gaat mee', async () => {
    open('?peildatum=2026-11-16');

    await rijen();
    const links = within(screen.getByRole('table', { name: /^Mijn taken/ })).getAllByRole('link');
    expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['M-1', '/meldingen/M-1?peildatum=2026-11-16'],
      ['M-3', '/meldingen/M-3?peildatum=2026-11-16'],
      ['Correctieverzoek', '/meldingen/M-1/verslag?peildatum=2026-11-16#correctieverzoek-CV-1'],
      ['M-1', '/meldingen/M-1?peildatum=2026-11-16'],
    ]);
  });

  it('één verzoek naar de API; de kop toont Mijn taken als huidig scherm, en de doelbalk het doel onderzoek', async () => {
    open();

    await rijen();
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).map((v) => v.pad)).toEqual(['/api/taken']);
    const kop = within(screen.getByRole('banner'));
    expect(kop.getByRole('link', { name: 'Mijn taken' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Doel: onderzoek.')).toBeDefined();
    expect(screen.getByText(/Elke melding in de lijst telt als een raadpleging/)).toBeDefined();
  });

  it('geen open taken: een zin, geen tabel', async () => {
    bff.routes['GET /api/taken'] = ok(geenTaken);
    open();

    expect(
      await screen.findByText('Er zijn geen open taken bij de meldingen die aan jou zijn toegewezen.'),
    ).toBeDefined();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('de API geeft een fout: een melding met role alert, geen tabel', async () => {
    bff.routes['GET /api/taken'] = () => ({ status: 500 });
    open();

    expect((await screen.findByRole('alert')).textContent).toContain('De taken konden niet worden opgehaald.');
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('mijn taken zonder rol consulent', () => {
  it('een teamleider: geen link in de kop en het scherm vraagt niets aan de API', async () => {
    bff.ingelogd(teamleider);
    open();

    expect(await screen.findByRole('banner')).toBeDefined();
    expect(within(screen.getByRole('banner')).queryByRole('link', { name: 'Mijn taken' })).toBeNull();
    expect(bff.verzoeken.some((v) => v.pad === '/api/taken')).toBe(false);
  });
});
