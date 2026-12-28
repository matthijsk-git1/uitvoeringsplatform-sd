import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { domeinVanPad, LINKS } from './Kop';
import { gebruikNepBff, ok } from './test/nep-bff';
import { consulentEnTeamleider, teamleider } from './voorbeelden/ik';
import { nieuweMelding } from './voorbeelden/melding';
import { teamwerkvoorraad } from './voorbeelden/teamwerkvoorraad';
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
      'Mijn werkvoorraad',
      'Mijn taken',
      'Contactmoment vastleggen',
    ]);
    expect(navigatie.getByRole('link', { name: 'Mijn werkvoorraad' }).getAttribute('aria-current')).toBe('page');
    expect(k.getByRole('button', { name: 'Uitloggen' })).toBeDefined();
  });

  it('op de zaak: de werkvoorraad is een link terug, met de peildatum, niet het huidige scherm', async () => {
    window.history.replaceState({}, '', '/meldingen/M-3?peildatum=2026-11-16');
    render(<App />);

    const link = (await kop()).getByRole('link', { name: 'Mijn werkvoorraad' });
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

  const meer = () => screen.findByRole('button', { name: 'Meer over dit doel' });

  it('op de werkvoorraad: één regel met het doel onderzoek en dat elke raadpleging in de audittrail komt', async () => {
    render(<App />);

    const balk = await screen.findByText('Doel: onderzoek.');
    expect(balk.closest('p')?.textContent).toBe(
      'Doel: onderzoek. Elke raadpleging komt in de audittrail. Meer over dit doel',
    );
    expect((await meer()).getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByText(/art\. 5\.1\.1 lid 1/).hidden).toBe(true);
  });

  it('meer over dit doel: de uitleg met de grondslag en wat er in de audittrail komt, met één klik open en dicht', async () => {
    render(<App />);

    const knop = await meer();
    fireEvent.click(knop);
    const uitleg = document.getElementById(knop.getAttribute('aria-controls') ?? '');
    expect(knop.getAttribute('aria-expanded')).toBe('true');
    expect(uitleg?.hidden).toBe(false);
    expect(uitleg?.textContent).toBe(
      'Je ziet de meldingen die aan jou zijn toegewezen, voor het onderzoek na de melding ' +
        '(Wmo 2015, art. 5.1.1 lid 1). Deze raadpleging komt met dit doel in de audittrail.',
    );
    fireEvent.click(knop);
    expect(uitleg?.hidden).toBe(true);
  });

  it('bij een contactmoment belooft de regel niet meer dan er gebeurt: anoniem komt er geen auditregel (R-019)', async () => {
    window.history.replaceState({}, '', '/contactmoment');
    render(<App />);

    const balk = await screen.findByText('Doel: contact vastleggen.');
    expect(balk.closest('p')?.textContent).toBe(
      'Doel: contact vastleggen. Vastleggen met een BSN komt in de audittrail. Meer over dit doel',
    );
  });

  it('op de zaak: het doel onderzoek, ook als de melding niet gevonden is (die poging staat ook in de audit)', async () => {
    window.history.replaceState({}, '', '/meldingen/M-2');
    render(<App />);

    await screen.findByRole('alert');
    expect(screen.getByText('Doel: onderzoek.')).toBeDefined();
    expect(screen.getByText(/^Je ziet wat je nodig hebt voor het onderzoek na deze melding/)).toBeDefined();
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

// De wissel tussen de lijsten (T5): de kop toont de werkvoorraad bij de rol consulent en de teamwerkvoorraad bij
// de rol teamleider, en wie beide heeft, ziet beide. De rollen bepalen alleen wat de kop toont; de API beslist per
// route.
describe('de kop van de teamleider', () => {
  beforeEach(() => {
    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraad);
    bff.routes['GET /api/teamwerkvoorraad'] = ok(teamwerkvoorraad);
  });

  const links = async () => within((await kop()).getByRole('navigation', { name: 'Werkplek' })).getAllByRole('link');

  it('alleen teamleider, op het startscherm: de teamwerkvoorraad als huidig scherm, werk overdragen, afwezigheid en de vernietigingslijst', async () => {
    bff.ingelogd(teamleider);
    render(<App />);

    const [link, overdragen, afwezigheid, vernietigingslijst, ...rest] = await links();
    expect(rest).toHaveLength(0);
    expect(vernietigingslijst?.textContent).toBe('Vernietigingslijst');
    expect(vernietigingslijst?.getAttribute('href')).toBe('/vernietigingslijst');
    expect(afwezigheid?.textContent).toBe('Afwezigheid');
    expect(afwezigheid?.getAttribute('href')).toBe('/team/afwezigheid');
    expect(overdragen?.textContent).toBe('Werk overdragen');
    expect(overdragen?.getAttribute('href')).toBe('/team/overdragen');
    expect(overdragen?.hasAttribute('aria-current')).toBe(false);
    expect(link?.textContent).toBe('Teamwerkvoorraad');
    expect(link?.getAttribute('href')).toBe('/team');
    expect(link?.getAttribute('aria-current')).toBe('page');
    expect((await kop()).getByRole('button', { name: 'Uitloggen' })).toBeDefined();
  });

  it('consulent en teamleider, op het startscherm: beide lijsten, de eigen werkvoorraad als huidig scherm', async () => {
    bff.ingelogd(consulentEnTeamleider);
    render(<App />);

    const gevonden = await links();
    expect(gevonden.map((l) => l.textContent)).toEqual([
      'Mijn werkvoorraad',
      'Mijn taken',
      'Teamwerkvoorraad',
      'Werk overdragen',
      'Afwezigheid',
      'Vernietigingslijst',
      'Contactmoment vastleggen',
    ]);
    expect(gevonden.map((l) => l.getAttribute('aria-current'))).toEqual(['page', null, null, null, null, null, null]);
    expect((await kop()).getByText('Heuvelstad · Werkplek Wmo')).toBeDefined();
  });

  it('consulent en teamleider, op de teamwerkvoorraad: die is het huidige scherm, de peildatum gaat mee', async () => {
    bff.ingelogd(consulentEnTeamleider);
    window.history.replaceState({}, '', '/team?peildatum=2026-11-16');
    render(<App />);

    await screen.findByRole('table', { name: /^Teamwerkvoorraad/ });
    const gevonden = await links();
    expect(gevonden.map((l) => l.getAttribute('href'))).toEqual([
      '/?peildatum=2026-11-16',
      '/taken?peildatum=2026-11-16',
      '/team?peildatum=2026-11-16',
      '/team/overdragen?peildatum=2026-11-16',
      '/team/afwezigheid?peildatum=2026-11-16',
      '/vernietigingslijst?peildatum=2026-11-16',
      '/contactmoment?peildatum=2026-11-16',
    ]);
    expect(gevonden.map((l) => l.getAttribute('aria-current'))).toEqual([null, null, 'page', null, null, null, null]);
  });

  it('op het adres van een zaak: de teamwerkvoorraad is een link terug, niet het huidige scherm', async () => {
    bff.ingelogd(teamleider);
    window.history.replaceState({}, '', '/meldingen/M-1');
    render(<App />);

    await screen.findByRole('alert');
    const [link] = await links();
    expect(link?.textContent).toBe('Teamwerkvoorraad');
    expect(link?.hasAttribute('aria-current')).toBe(false);
  });
});

describe('zonder sessie', () => {
  it('geen kop', async () => {
    render(<App />);

    await screen.findByRole('heading', { level: 1, name: 'Werkplek' });
    expect(screen.queryByRole('banner')).toBeNull();
  });
});

describe('elk scherm hoort uitdrukkelijk bij een domein (AUD-054)', () => {
  const app =
    import.meta.glob<string>('./App.tsx', { query: '?raw', import: 'default', eager: true })['./App.tsx'] ?? '';
  const paden = [...new Set([...app.matchAll(/scherm\(\s*'([^']+)'/g)].map((m) => m[1] ?? ''))];

  it('de schermen van de werkplek, elk met een domein', () => {
    expect(paden.length).toBeGreaterThan(20);
    expect(paden.filter((pad) => domeinVanPad(pad.replaceAll(/:\w+/g, 'X-1')) === undefined)).toEqual([]);
  });

  it('een link in de kop staat bij het domein van zijn scherm', () => {
    for (const link of LINKS) expect(domeinVanPad(link.pad), link.pad).toBe(link.domein);
  });

  it.each(['/inkomen', '/inkomen/aanvragen/X-1', '/bijstandig', '/jeugdig', '/teams', '/bestaat-niet'])(
    '%s hoort bij geen domein, ook niet vanzelf bij de Wmo',
    (pad) => {
      expect(domeinVanPad(pad)).toBeUndefined();
    },
  );

  it('op een adres dat niet bestaat, blijven de links van het eigen domein staan', async () => {
    bff.ingelogd({ gemeente: 'vlietdorp', rollen: ['jeugdconsulent', 'jeugdteamleider'] });
    window.history.replaceState({}, '', '/bestaat-niet');
    render(<App />);
    expect((await kop()).getByText('Vlietdorp · Werkplek Jeugd')).toBeDefined();
  });

  it('zonder rol en op een adres dat niet bestaat, noemt de kop geen domein', async () => {
    bff.ingelogd({ gemeente: 'vlietdorp', rollen: [] });
    window.history.replaceState({}, '', '/bestaat-niet');
    render(<App />);
    expect((await kop()).getByText('Vlietdorp · Werkplek')).toBeDefined();
  });
});
