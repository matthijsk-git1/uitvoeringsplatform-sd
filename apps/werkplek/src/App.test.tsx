import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

// Een nep-BFF: per methode en pad een antwoord. Alles gaat via de BFF (ADR-0018); de werkplek
// ziet nooit een token.
type Route = (init?: RequestInit) => { status: number; lichaam?: unknown };
let routes: Record<string, Route>;
let verzoeken: { methode: string; pad: string; headers: Headers }[];

beforeEach(() => {
  verzoeken = [];
  routes = {
    'GET /auth/ik': () => ({ status: 401 }),
    'GET /auth/gemeenten': () => ({
      status: 200,
      lichaam: [
        { id: 'vlietdorp', naam: 'Vlietdorp' },
        { id: 'heuvelstad', naam: 'Heuvelstad' },
      ],
    }),
  };
  vi.stubGlobal('fetch', async (pad: string, init?: RequestInit) => {
    const methode = init?.method ?? 'GET';
    verzoeken.push({ methode, pad, headers: new Headers(init?.headers) });
    const route = routes[`${methode} ${pad.split('?')[0]}`];
    if (!route) return new Response(null, { status: 404 });
    const { status, lichaam } = route(init);
    return new Response(lichaam === undefined ? null : JSON.stringify(lichaam), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  });
  window.history.replaceState({}, '', '/');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ingelogd = (rollen: string[] = ['consulent']) => {
  routes['GET /auth/ik'] = () => ({ status: 200, lichaam: { gemeente: 'vlietdorp', rollen } });
};

const regel = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  meldingsdatum: '2026-10-12',
  status: 'nieuw',
  einddatum: '2026-11-23',
  termijnstatus: 'let op',
  resterendeDagen: 7,
  uitleg:
    'Het onderzoek moet uiterlijk op 23 november 2026 klaar zijn: zes weken na de melding van 12 oktober 2026 (Wmo 2015, art. 2.3.2).',
  ...extra,
});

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

describe('werkvoorraad (ingelogd als consulent)', () => {
  beforeEach(() => {
    ingelogd();
    routes['GET /api/werkvoorraad'] = () => ({
      status: 200,
      lichaam: {
        peildatum: '2026-11-16',
        meldingen: [
          regel('M-3'),
          regel('M-1', {
            meldingsdatum: '2026-11-02',
            einddatum: '2026-12-14',
            termijnstatus: 'ruim',
            resterendeDagen: 28,
            status: 'in behandeling',
          }),
        ],
      },
    });
  });

  it('toont de meldingen in de volgorde van de API, met termijn, uitleg en status', async () => {
    render(<App />);

    const tabel = await screen.findByRole('table', { name: /Werkvoorraad/ });
    const rijen = within(tabel).getAllByRole('row').slice(1);
    expect(rijen.map((r) => within(r).getAllByRole('cell')[0]?.textContent)).toEqual(['M-3', 'M-1']);

    const m3 = within(rijen[0] as HTMLElement);
    expect(m3.getByText('12 oktober 2026')).toBeDefined();
    expect(m3.getByText('23 november 2026')).toBeDefined();
    expect(m3.getByText('let op, nog 7 dagen')).toBeDefined();
    expect(m3.getByText(/zes weken na de melding van 12 oktober 2026 \(Wmo 2015, art\. 2\.3\.2\)/)).toBeDefined();
    expect(m3.getByText('nieuw')).toBeDefined();
  });

  it('noemt de gemeente en de peildatum', async () => {
    render(<App />);

    expect(await screen.findByText(/Ingelogd bij Vlietdorp, peildatum 16 november 2026/)).toBeDefined();
  });

  it('alleen een nieuwe melding heeft de knop oppakken', async () => {
    render(<App />);

    expect(await screen.findByRole('button', { name: 'Oppakken melding M-3' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Oppakken melding M-1' })).toBeNull();
  });

  it('oppakken: POST met de CSRF-header, daarna de werkvoorraad opnieuw en een bevestiging', async () => {
    let opgepakt = false;
    routes['POST /api/meldingen/M-3/oppakken'] = () => {
      opgepakt = true;
      return { status: 200, lichaam: { id: 'M-3', status: 'in behandeling' } };
    };
    const voor = routes['GET /api/werkvoorraad'];
    routes['GET /api/werkvoorraad'] = (init) => {
      const antwoord = voor?.(init) ?? { status: 500 };
      if (!opgepakt) return antwoord;
      const lichaam = antwoord.lichaam as { meldingen: { id: string; status: string }[] };
      return {
        status: 200,
        lichaam: {
          ...lichaam,
          meldingen: lichaam.meldingen.map((m) => (m.id === 'M-3' ? { ...m, status: 'in behandeling' } : m)),
        },
      };
    };
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Oppakken melding M-3' }));

    expect((await screen.findByRole('status')).textContent).toContain('Melding M-3 is opgepakt');
    const post = verzoeken.find((v) => v.methode === 'POST');
    expect(post?.pad).toBe('/api/meldingen/M-3/oppakken');
    expect(post?.headers.get('x-werkplek')).toBe('1');
    expect(screen.queryByRole('button', { name: 'Oppakken melding M-3' })).toBeNull();
    expect(verzoeken.filter((v) => v.pad.startsWith('/api/werkvoorraad'))).toHaveLength(2);
  });

  it('oppakken van een melding die niet meer kan: een melding, geen fout', async () => {
    routes['POST /api/meldingen/M-3/oppakken'] = () => ({
      status: 409,
      lichaam: { message: 'De melding is afgerond en kan niet meer worden opgepakt.' },
    });
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Oppakken melding M-3' }));

    expect((await screen.findByRole('status')).textContent).toContain('Melding M-3 kan niet meer worden opgepakt');
  });

  it('een melding zonder einddatum: geen badge, wel de uitleg', async () => {
    routes['GET /api/werkvoorraad'] = () => ({
      status: 200,
      lichaam: {
        peildatum: '2026-11-16',
        meldingen: [
          regel('M-9', {
            einddatum: null,
            termijnstatus: null,
            resterendeDagen: null,
            uitleg: 'De einddatum is nog niet te bepalen: de feestdagentabel dekt 2028 niet volledig.',
          }),
        ],
      },
    });
    render(<App />);

    const rij = within(
      (await screen.findByText(/feestdagentabel dekt 2028 niet volledig/)).closest('tr') as HTMLElement,
    );
    expect(rij.getByText('onbekend')).toBeDefined();
    expect(rij.queryByText(/^(ruim|let op|vandaag|verstreken)/)).toBeNull();
  });

  it('een lege werkvoorraad: dat staat er', async () => {
    routes['GET /api/werkvoorraad'] = () => ({ status: 200, lichaam: { peildatum: '2026-11-16', meldingen: [] } });
    render(<App />);

    expect(await screen.findByText('Er zijn geen meldingen aan jou toegewezen.')).toBeDefined();
  });

  it('lukt het ophalen niet: een foutmelding', async () => {
    routes['GET /api/werkvoorraad'] = () => ({ status: 500 });
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain('De werkvoorraad kon niet worden opgehaald');
  });

  it('uitloggen: POST met de CSRF-header en dan naar de uitlog-URL', async () => {
    routes['POST /auth/uitloggen'] = () => ({
      status: 200,
      lichaam: { uitlogUrl: 'http://127.0.0.1:8080/realms/vlietdorp/logout' },
    });
    const naar = vi.fn();
    render(<App navigeer={naar} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Uitloggen' }));

    await vi.waitFor(() => expect(naar).toHaveBeenCalledWith('http://127.0.0.1:8080/realms/vlietdorp/logout'));
    expect(verzoeken.find((v) => v.pad === '/auth/uitloggen')?.headers.get('x-werkplek')).toBe('1');
  });
});

describe('ingelogd als teamleider', () => {
  it('nog geen werkvoorraad voor deze rol, en geen verzoek naar de werkvoorraad', async () => {
    ingelogd(['teamleider']);
    render(<App />);

    expect(await screen.findByText(/Voor teamleiders is er nog geen werkvoorraad/)).toBeDefined();
    expect(verzoeken.some((v) => v.pad.startsWith('/api/werkvoorraad'))).toBe(false);
  });
});

describe('peildatum in de URL', () => {
  beforeEach(() => {
    ingelogd();
    routes['GET /api/werkvoorraad'] = () => ({
      status: 200,
      lichaam: { peildatum: '2026-11-16', meldingen: [regel('M-3')] },
    });
  });

  it('een geldige peildatum gaat mee naar de API en naar de links', async () => {
    window.history.replaceState({}, '', '/?peildatum=2026-11-16');
    render(<App />);

    expect((await screen.findByRole('link', { name: 'M-3' })).getAttribute('href')).toBe(
      '/meldingen/M-3?peildatum=2026-11-16',
    );
    expect(verzoeken.find((v) => v.pad.startsWith('/api/werkvoorraad'))?.pad).toBe(
      '/api/werkvoorraad?peildatum=2026-11-16',
    );
  });

  it('een ongeldige peildatum wordt genegeerd', async () => {
    window.history.replaceState({}, '', '/?peildatum=morgen');
    render(<App />);

    expect((await screen.findByRole('link', { name: 'M-3' })).getAttribute('href')).toBe('/meldingen/M-3');
    expect(verzoeken.find((v) => v.pad.startsWith('/api/werkvoorraad'))?.pad).toBe('/api/werkvoorraad');
  });
});

describe('een melding openen', () => {
  beforeEach(() => {
    ingelogd();
    routes['GET /api/werkvoorraad'] = () => ({
      status: 200,
      lichaam: { peildatum: '2026-11-16', meldingen: [regel('M-3')] },
    });
    routes['GET /api/meldingen/M-3'] = () => ({ status: 200, lichaam: regel('M-3') });
  });

  it('vanuit de werkvoorraad: het ID is een link naar de melding', async () => {
    render(<App />);

    expect((await screen.findByRole('link', { name: 'M-3' })).getAttribute('href')).toBe('/meldingen/M-3');
  });

  it('de pagina van een melding toont termijn, uitleg, status en de knop oppakken', async () => {
    window.history.replaceState({}, '', '/meldingen/M-3?peildatum=2026-11-16');
    render(<App />);

    expect(await screen.findByText('let op, nog 7 dagen')).toBeDefined();
    expect(screen.getByRole('heading', { level: 1, name: 'Melding M-3' })).toBeDefined();
    expect(screen.getByText(/zes weken na de melding van 12 oktober 2026/)).toBeDefined();
    expect(screen.getByText('nieuw')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Oppakken melding M-3' })).toBeDefined();
    expect(verzoeken.find((v) => v.pad.startsWith('/api/meldingen/'))?.pad).toBe(
      '/api/meldingen/M-3?peildatum=2026-11-16',
    );
    expect(screen.getByRole('link', { name: 'Terug naar de werkvoorraad' }).getAttribute('href')).toBe(
      '/?peildatum=2026-11-16',
    );
  });

  it('oppakken op de pagina van de melding: daarna in behandeling', async () => {
    let opgepakt = false;
    routes['POST /api/meldingen/M-3/oppakken'] = () => {
      opgepakt = true;
      return { status: 200, lichaam: { id: 'M-3', status: 'in behandeling' } };
    };
    routes['GET /api/meldingen/M-3'] = () => ({
      status: 200,
      lichaam: regel('M-3', { status: opgepakt ? 'in behandeling' : 'nieuw' }),
    });
    window.history.replaceState({}, '', '/meldingen/M-3');
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Oppakken melding M-3' }));

    expect((await screen.findByRole('status')).textContent).toContain('Melding M-3 is opgepakt');
    expect(await screen.findByText('in behandeling')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Oppakken melding M-3' })).toBeNull();
  });

  it('een melding die niet bestaat of niet aan jou is toegewezen: niet gevonden', async () => {
    window.history.replaceState({}, '', '/meldingen/M-2');
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain('Deze melding is niet gevonden');
    expect(screen.queryByRole('button', { name: /Oppakken/ })).toBeNull();
  });
});
