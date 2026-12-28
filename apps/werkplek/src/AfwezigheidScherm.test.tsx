import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { niemandAfwezig, tweeAfwezig } from './voorbeelden/afwezigheid';
import { consulent, teamleider } from './voorbeelden/ik';
import { eenTeam, geenTeams, mijnTeams } from './voorbeelden/mijn-teams';

// Afwezigheid op `/team/afwezigheid` (R-009, AUD-069): de teamleider legt van een consulent in een eigen team de eerste en de laatste dag
// vast. De API toetst; het scherm zet de fout bij het veld. Nooit een veld voor een reden, en nooit een intern ID in beeld.

const bff = gebruikNepBff();
const LIJST = 'GET /api/teams/noord/afwezigheid';
const VASTLEGGEN = 'POST /api/teams/noord/afwezigheid';
const EINDDATUM = 'POST /api/teams/noord/afwezigheid/1/einddatum';
const VERWIJDEREN = 'POST /api/teams/noord/afwezigheid/1/verwijderen';

const gedaan = (lichaam: unknown): Route => ok(lichaam);
const ongeldig =
  (reden: string): Route =>
  () => ({ status: 422, lichaam: { message: `Ongeldige invoer: ${reden}`, statusCode: 422, reden } });
const invoer = (naam: string) => screen.getByLabelText<HTMLInputElement>(naam);
const vul = (veld: HTMLElement, waarde: string) => fireEvent.change(veld, { target: { value: waarde } });
const knop = (naam: string | RegExp) => screen.getByRole('button', { name: naam });
const uitkomst = () => document.getElementById('afwezigheid-uitkomst');
const verstuurd = () => bff.verzoeken.filter((v) => v.methode === 'POST').map((v) => [v.pad, v.body]);

/** Opent het scherm met Team Noord en wacht op de lijst. */
async function open() {
  render(<App />);
  const team = await screen.findByRole('combobox', { name: 'Team' });
  vul(team, 'noord');
  await screen.findByRole('table');
}
async function vulIn({ consulent: wie = 'C-23', van = '2026-12-14', tot = '2026-12-18' } = {}) {
  await open();
  vul(screen.getByRole('combobox', { name: 'Consulent' }), wie);
  vul(invoer('Eerste dag'), van);
  vul(invoer('Laatste dag'), tot);
  fireEvent.click(knop('Vastleggen'));
}

beforeEach(() => {
  bff.ingelogd(teamleider);
  bff.routes['GET /api/mijn-teams'] = ok(mijnTeams);
  bff.routes[LIJST] = ok(tweeAfwezig);
  window.history.replaceState({}, '', '/team/afwezigheid');
});

describe('het scherm', () => {
  it('in de kop als huidig scherm, met het doel; wat er wel en niet gebeurt, en geen veld voor een reden', async () => {
    await open();

    const link = within(screen.getByRole('navigation', { name: 'Werkplek' })).getByRole('link', {
      name: 'Afwezigheid',
    });
    expect(link.getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Doel: werk verdelen.')).toBeDefined();
    expect(screen.getByText(/wijst het systeem geen nieuwe meldingen aan de consulent toe/)).toBeDefined();
    const main = within(screen.getByRole('main'));
    expect(main.getByRole('link', { name: 'Werk overdragen' }).getAttribute('href')).toBe('/team/overdragen');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByLabelText(/reden/i)).toBeNull();
  });

  it('per consulent de eerste en de laatste dag, of dat die nog niet bekend is; geen intern ID', async () => {
    await open();

    const rijen = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(
      rijen.map((r) =>
        within(r)
          .getAllByRole('cell')
          .slice(0, 3)
          .map((c) => c.textContent),
      ),
    ).toEqual([
      ['Fatima Synthetisch', 'Eerste dag 7 december 2026', 'Laatste dag nog niet bekend'],
      ['Daan Synthetisch', 'Eerste dag 11 januari 2027', 'Laatste dag 15 januari 2027'],
    ]);
    expect(screen.getByRole('main').textContent).not.toMatch(/C-\d/);
  });

  it('één team: meteen de lijst, zonder keuze; niemand afwezig staat er', async () => {
    bff.routes['GET /api/mijn-teams'] = ok(eenTeam);
    bff.routes[LIJST] = ok(niemandAfwezig);
    render(<App />);

    expect(await screen.findByText('Er is nu niemand afwezig, en er staat niets gepland.')).toBeDefined();
    expect(screen.queryByRole('combobox', { name: 'Team' })).toBeNull();
  });

  it('geen team, een fout bij de teams en een fout bij de lijst', async () => {
    bff.routes['GET /api/mijn-teams'] = ok(geenTeams);
    const { unmount } = render(<App />);
    expect(await screen.findByText('Je bent van geen team teamleider.')).toBeDefined();
    unmount();

    bff.routes['GET /api/mijn-teams'] = () => ({ status: 500 });
    const tweede = render(<App />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/^De consulenten van jouw teams konden niet/);
    tweede.unmount();

    bff.routes['GET /api/mijn-teams'] = ok(eenTeam);
    bff.routes[LIJST] = () => ({ status: 404 });
    render(<App />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/^De afwezigheid in Team Noord kon niet worden/);
  });

  it('een consulent heeft dit scherm niet, en de API wordt niets gevraagd', async () => {
    bff.ingelogd(consulent);
    render(<App />);

    expect(await screen.findByText('Dit scherm is er niet voor jouw rol.')).toBeDefined();
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/'))).toHaveLength(0);
  });
});

describe('vastleggen', () => {
  it('stuurt de consulent en de dagen, zegt wat er is vastgelegd, en maakt het formulier leeg', async () => {
    bff.routes[VASTLEGGEN] = gedaan({ id: '3', medewerker: 'C-20', van: '2026-12-14', totEnMet: '2026-12-18' });
    await vulIn({ consulent: 'C-20' });

    expect(
      await screen.findByText('Daan Synthetisch is afwezig van 14 december 2026 tot en met 18 december 2026.'),
    ).toBeDefined();
    expect(verstuurd()).toEqual([
      ['/api/teams/noord/afwezigheid', { medewerker: 'C-20', van: '2026-12-14', totEnMet: '2026-12-18' }],
    ]);
    await waitFor(() => expect(document.activeElement).toBe(uitkomst()));
    expect(invoer('Eerste dag').value).toBe('');
    expect(bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === LIJST)).toHaveLength(2);
  });

  it('zonder laatste dag: die gaat als null mee', async () => {
    bff.routes[VASTLEGGEN] = gedaan({ id: '3', medewerker: 'C-20', van: '2026-12-14', totEnMet: null });
    await vulIn({ consulent: 'C-20', tot: '' });

    expect(
      await screen.findByText('Daan Synthetisch is afwezig van 14 december 2026. De laatste dag is nog niet bekend.'),
    ).toBeDefined();
    expect(verstuurd()[0]?.[1]).toEqual({ medewerker: 'C-20', van: '2026-12-14', totEnMet: null });
  });

  it.each([
    ['medewerker ontbreekt', 'Consulent', 'Kies een consulent.'],
    ['begindatum klopt niet', 'Eerste dag', 'Vul de eerste dag in.'],
    ['einddatum is al voorbij', 'Laatste dag', 'Deze dag is al voorbij. Kies vandaag of een latere dag.'],
  ])('%s: bij het veld, met de focus erop, en wat er stond blijft staan', async (reden, veld, tekst) => {
    bff.routes[VASTLEGGEN] = ongeldig(reden);
    await vulIn();

    expect(await screen.findByText(tekst)).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(invoer(veld)));
    expect(invoer(veld).getAttribute('aria-invalid')).toBe('true');
    expect(invoer('Eerste dag').value).toBe('2026-12-14');
  });

  it.each<[string, Route, RegExp]>([
    ['404', () => ({ status: 404 }), /^Er is niets veranderd: je bent geen teamleider \(meer\) van dit team/],
    ['503', () => ({ status: 503, headers: { 'Retry-After': '2' } }), /Probeer het over 2 seconden opnieuw\.$/],
    ['502', () => ({ status: 502 }), /^Het is niet zeker of het is gelukt/],
    ['500', () => ({ status: 500 }), /^Er is niets veranderd\. Probeer het opnieuw\.$/],
  ])('%s: op de vaste plek, met de focus erop', async (_, route, tekst) => {
    bff.routes[VASTLEGGEN] = route;
    await vulIn();

    expect((await screen.findByRole('alert')).textContent).toMatch(tekst);
    await waitFor(() => expect(document.activeElement).toBe(uitkomst()));
    expect(invoer('Eerste dag').value).toBe('2026-12-14');
  });
});

describe('wijzigen en verwijderen', () => {
  const wijzig = /^Laatste dag wijzigen van Fatima Synthetisch, afwezig vanaf 7 december 2026$/;
  const verwijder = /^Verwijderen: Fatima Synthetisch, afwezig vanaf 7 december 2026$/;

  it('een laatste dag: het formulier onder de rij, met de focus op het veld; daarna wat er geldt', async () => {
    bff.routes[EINDDATUM] = gedaan({ id: '1', medewerker: 'C-15', van: '2026-12-07', totEnMet: '2026-12-11' });
    await open();
    fireEvent.click(knop(wijzig));

    const formulier = within(screen.getByRole('form', { name: 'Laatste dag wijzigen van Fatima Synthetisch' }));
    const veld = formulier.getByLabelText<HTMLInputElement>('Laatste dag');
    await waitFor(() => expect(document.activeElement).toBe(veld));
    vul(veld, '2026-12-11');
    fireEvent.click(formulier.getByRole('button', { name: 'Opslaan' }));

    expect(
      await screen.findByText('De laatste dag van de afwezigheid van Fatima Synthetisch is 11 december 2026.'),
    ).toBeDefined();
    expect(verstuurd()).toEqual([['/api/teams/noord/afwezigheid/1/einddatum', { totEnMet: '2026-12-11' }]]);
    expect(screen.queryByRole('form', { name: /^Laatste dag wijzigen/ })).toBeNull();
  });

  it('een fout van de API staat bij dat veld, niet bij het formulier eronder', async () => {
    bff.routes[EINDDATUM] = ongeldig('einddatum voor begindatum');
    await open();
    fireEvent.click(knop(wijzig));
    fireEvent.click(knop('Opslaan'));

    await screen.findByText('De laatste dag ligt voor de eerste. Kies een latere dag.');
    const formulier = within(screen.getByRole('form', { name: /^Laatste dag wijzigen/ }));
    await waitFor(() => expect(document.activeElement).toBe(formulier.getByLabelText('Laatste dag')));
    expect(document.querySelectorAll('[aria-invalid]')).toHaveLength(1);
    // Annuleren sluit het formulier, met de focus terug op de knop.
    fireEvent.click(formulier.getByRole('button', { name: 'Annuleren' }));
    await waitFor(() => expect(document.activeElement).toBe(knop(wijzig)));
    expect(verstuurd()).toHaveLength(1);
  });

  it('verwijderen vraagt eerst een bevestiging', async () => {
    bff.routes[VERWIJDEREN] = gedaan({ id: '1' });
    await open();
    fireEvent.click(knop(verwijder));
    expect(verstuurd()).toEqual([]);

    fireEvent.click(knop('Ja, verwijderen'));
    expect(
      await screen.findByText('De afwezigheid van Fatima Synthetisch vanaf 7 december 2026 is verwijderd.'),
    ).toBeDefined();
    expect(verstuurd()).toEqual([['/api/teams/noord/afwezigheid/1/verwijderen', undefined]]);
    await waitFor(() => expect(document.activeElement).toBe(uitkomst()));
  });
});
