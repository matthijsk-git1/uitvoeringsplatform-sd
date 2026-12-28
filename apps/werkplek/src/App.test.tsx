import { render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { haalIk } from './bff/ik';
import { haalWerkvoorraad } from './bff/werkvoorraad';
import { gebruikNepBff, ok } from './test/nep-bff';
import { consulent, consulentEnTeamleider, teamleider, zonderRol } from './voorbeelden/ik';
import { teamwerkvoorraadMetEenMelding } from './voorbeelden/teamwerkvoorraad';
import { werkvoorraadMetEenMelding } from './voorbeelden/werkvoorraad';

// De wissel tussen de schermen: welk scherm bij welke rol en welk adres. Wat een scherm zelf toont en doet,
// staat in de test van dat scherm (`*Scherm.test.tsx`).

// Nagebootst, om een fout tijdens het tekenen te zien (AUD-094); wat het scherm doet, staat in de eigen test.
vi.mock('./ContactmomentScherm', () => ({
  ContactmomentScherm: () => {
    throw new Error('synthetische fout bij het tekenen');
  },
}));

const bff = gebruikNepBff();

// Het startscherm (`/`) bij beide rollen: met de rol consulent de eigen werkvoorraad, met alleen de rol teamleider
// de teamwerkvoorraad (plan van aanpak, keuze 5; plan-werkplek-teamwerkvoorraad.md). De rollen kiezen alleen het
// scherm; de API beslist per route.
describe('het startscherm', () => {
  it('alleen teamleider: de teamwerkvoorraad, en geen verzoek naar de werkvoorraad', async () => {
    bff.ingelogd(teamleider);
    bff.routes['GET /api/teamwerkvoorraad'] = ok(teamwerkvoorraadMetEenMelding);
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Teamwerkvoorraad' })).toBeDefined();
    // De kop staat er al voordat het scherm zijn gegevens ophaalt: wacht op de melding, dan pas de verzoeken tellen.
    await screen.findByText('2026-000003');
    // De teamwerkvoorraad en de eigen teams voor de namen (T2, ADR-0034); de eigen werkvoorraad niet.
    expect(
      bff.verzoeken
        .filter((v) => v.pad.startsWith('/api/'))
        .map((v) => v.pad)
        .sort(),
    ).toEqual(['/api/mijn-teams', '/api/teamwerkvoorraad']);
  });

  it('consulent en teamleider: de eigen werkvoorraad, en geen verzoek naar de teamwerkvoorraad', async () => {
    bff.ingelogd(consulentEnTeamleider);
    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraadMetEenMelding);
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Werkvoorraad' })).toBeDefined();
    // Idem: wacht op de melding voordat de verzoeken worden geteld.
    await screen.findByRole('link', { name: '2026-000003' });
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).map((v) => v.pad)).toEqual(['/api/werkvoorraad']);
  });

  it('zonder rol: geen tekst over teamleiders en geen verzoek naar de API', async () => {
    bff.ingelogd(zonderRol);
    render(<App />);

    expect(await screen.findByText('Voor jouw account is er nog geen werkvoorraad in deze werkplek.')).toBeDefined();
    expect(screen.getByRole('heading', { level: 1, name: 'Nog geen werkvoorraad' })).toBeDefined();
    expect(bff.verzoeken.some((v) => v.pad.startsWith('/api/'))).toBe(false);
  });
});

describe('de teamwerkvoorraad (`/team`)', () => {
  it('consulent en teamleider: de teamwerkvoorraad', async () => {
    bff.ingelogd(consulentEnTeamleider);
    bff.routes['GET /api/teamwerkvoorraad'] = ok(teamwerkvoorraadMetEenMelding);
    window.history.replaceState({}, '', '/team');
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Teamwerkvoorraad' })).toBeDefined();
  });

  it.each([
    ['een consulent', consulent],
    ['een medewerker zonder rol', zonderRol],
  ])('%s: een zin, geen doelbalk en geen verzoek naar de API', async (_, ik) => {
    bff.ingelogd(ik);
    window.history.replaceState({}, '', '/team');
    render(<App />);

    expect(await screen.findByText('Dit scherm is er niet voor jouw rol.')).toBeDefined();
    expect(screen.getByRole('heading', { level: 1, name: 'Geen toegang tot dit scherm' })).toBeDefined();
    expect(screen.queryByText(/Doel:/)).toBeNull();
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
  it.each([
    [teamleider, '#werkvoorraad-vandaag', 'de teamwerkvoorraad'],
    [consulent, '#werkvoorraad-vandaag&zoek=test', 'de werkvoorraad'],
    [consulent, '#https://voorbeeld.invalid/', 'de werkvoorraad'],
  ] as const)(
    'negeert een verkeerd terugkeeradres of een termijn voor een andere rol (%s, %s)',
    async (ik, anker, naam) => {
      bff.ingelogd(ik);
      window.history.replaceState({}, '', `/meldingen/M-3${anker}`);
      render(<App />);
      const link = await screen.findByRole('link', { name: `Terug naar ${naam}` });
      expect(link.getAttribute('href')).toBe('/');
    },
  );

  it('vanuit de werkvoorraad: het ID is een link naar de melding', async () => {
    bff.ingelogd();
    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraadMetEenMelding);
    render(<App />);

    expect((await screen.findByRole('link', { name: '2026-000003' })).getAttribute('href')).toBe('/meldingen/M-3');
  });
});

// De link terug op de zaak gaat naar het startscherm (`/`); de tekst zegt wat daar staat (keuze 5).
describe.each([
  ['een consulent', consulent, 'Terug naar de werkvoorraad'],
  ['een consulent die ook teamleider is', consulentEnTeamleider, 'Terug naar de werkvoorraad'],
  ['een teamleider zonder rol consulent', teamleider, 'Terug naar de teamwerkvoorraad'],
])('%s op de zaak', (_, ik, tekst) => {
  it(`de link terug heet "${tekst}" en gaat naar het startscherm, met de peildatum`, async () => {
    bff.ingelogd(ik);
    window.history.replaceState({}, '', '/meldingen/M-1?peildatum=2026-11-16');
    render(<App />);

    await screen.findByRole('alert');
    expect(screen.getByRole('link', { name: tekst }).getAttribute('href')).toBe('/?peildatum=2026-11-16');
  });
});

describe('een scherm dat vastloopt (AUD-094)', () => {
  afterEach(() => window.history.replaceState({}, '', '/'));

  it('uitleg en een weg terug, zonder de fout zelf, en uitloggen kan nog', async () => {
    const consolefout = vi.spyOn(console, 'error').mockImplementation(() => {});
    bff.ingelogd(consulent);
    window.history.replaceState({}, '', '/contactmoment');
    render(<App />);

    const uitleg = await screen.findByRole('alert');
    expect(uitleg.textContent).toContain('Dit scherm kan nu niet worden getoond.');
    expect(uitleg.textContent).not.toContain('synthetische fout');
    expect(screen.getByRole('link', { name: 'Naar het begin van de werkplek' }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('button', { name: 'Uitloggen' })).toBeDefined();
    consolefout.mockRestore();
  });
});

describe('het verzoeknummer bij een storing (AUD-009)', () => {
  const NUMMER = '7K2M-Q9XD-4TWH';
  const headers = { 'X-Verzoeknummer': NUMMER };

  it.each([500, 502, 504])(
    '%i: naast de uitleg van het scherm staat het nummer om door te geven; lukt het weer, dan is het weg',
    async (status) => {
      bff.ingelogd(consulent);
      bff.routes['GET /api/werkvoorraad'] = () => ({ status, headers });
      render(<App />);

      const melding = await screen.findByText(
        new RegExp(`Geef dan dit verzoeknummer door aan je beheerder: ${NUMMER}`),
      );
      expect(melding.closest('[aria-live="polite"]')).not.toBeNull();
      expect(await screen.findByRole('alert')).toBeDefined();

      // Een ander verzoek dat lukt, zegt niets over dit verzoek.
      await haalIk();
      expect(screen.queryByText(new RegExp(NUMMER))).not.toBeNull();
      bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraadMetEenMelding);
      await haalWerkvoorraad();
      await waitFor(() => expect(screen.queryByText(new RegExp(NUMMER))).toBeNull());
    },
  );

  it('ook als de werkplek zelf niet opstart', async () => {
    bff.routes['GET /auth/ik'] = () => ({ status: 502, headers });
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain('De werkplek is nu niet bereikbaar.');
    expect(await screen.findByText(new RegExp(NUMMER))).toBeDefined();
  });

  it.each([
    ['even bezet (503)', { status: 503, headers: { ...headers, 'Retry-After': '1' } }],
    ['geen toegang (403)', { status: 403, headers }],
    ['een storing zonder nummer, zoals van nginx', { status: 502 }],
  ])('%s: geen nummer', async (_naam, antwoord) => {
    bff.ingelogd(consulent);
    bff.routes['GET /api/werkvoorraad'] = () => antwoord;
    render(<App />);

    await screen.findByRole('alert');
    expect(screen.queryByText(/verzoeknummer/)).toBeNull();
  });
});

describe('een verlopen sessie (AUD-064)', () => {
  afterEach(() => window.history.replaceState({}, '', '/'));

  it('elk scherm zegt het op dezelfde plek, met opnieuw inloggen in een nieuw tabblad; lukt een verzoek weer, dan is het weg', async () => {
    bff.ingelogd(consulent);
    bff.routes['GET /api/werkvoorraad'] = () => ({ status: 401 });
    render(<App />);

    const uitleg = await screen.findByText(/Je sessie is verlopen/);
    expect(uitleg.closest('[aria-live]')).not.toBeNull();
    const link = within(uitleg).getByRole('link', { name: /log opnieuw in in een nieuw tabblad/ });
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener');

    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraadMetEenMelding);
    await haalWerkvoorraad();
    await waitFor(() => expect(screen.queryByText(/sessie is verlopen/)).toBeNull());
  });

  it('geen toegang (403) is geen verlopen sessie', async () => {
    bff.ingelogd(consulent);
    bff.routes['GET /api/werkvoorraad'] = () => ({ status: 403 });
    render(<App />);

    await screen.findByRole('alert');
    expect(screen.queryByText(/sessie is verlopen/)).toBeNull();
  });

  it('een zaak openen zonder sessie: na het inloggen kom je terug bij deze zaak (AUD-064)', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1/verslag');
    render(<App />);

    expect((await screen.findByText(/niet ingelogd, of je sessie is verlopen/)).textContent).toContain(
      'Na het inloggen kom je terug bij deze zaak.',
    );
    expect((await screen.findByRole('link', { name: 'Inloggen bij Vlietdorp' })).getAttribute('href')).toBe(
      '/auth/inloggen/vlietdorp?scherm=verslag&zaak=M-1',
    );
  });

  it('een ander adres openen zonder sessie: het startscherm zegt dat inloggen eerst nodig is', async () => {
    window.history.replaceState({}, '', '/taken');
    render(<App />);

    expect((await screen.findByText(/niet ingelogd, of je sessie is verlopen/)).textContent).toContain(
      'Open daarna deze link opnieuw.',
    );
  });

  it('elk verzoek aan de API gaat langs de bewaking van de sessie', () => {
    // De sessie zelf (`/auth/…`) hoort er niet bij: daar betekent een 401 dat er geen sessie is.
    const bron = import.meta.glob<string>('./**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });
    const zonder = Object.entries(bron).flatMap(([pad, tekst]) =>
      pad.includes('.test.') || pad === './sessie.ts'
        ? []
        : [...tekst.matchAll(/\bfetch\((?!'\/auth\/)/g)].map(() => pad),
    );
    expect(Object.keys(bron).length).toBeGreaterThan(50);
    expect(zonder).toEqual([]);
  });
});
