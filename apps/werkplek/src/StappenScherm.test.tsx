import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import { consulent, teamleider } from './voorbeelden/ik';
import { stappenVanEenTeam, stappenVanTweeTeams, stappenZonderTeam } from './voorbeelden/stappen';
import { bijDeAanbieder, inOnderzoek, niemandWacht, veelBijDeInwoner } from './voorbeelden/zaken-in-stap';

// Waar ligt het werk (R-083, ADR-0053): het tabblad met de aantallen per stap, en de zaken in één stap. Geen naam van een consulent.

const bff = gebruikNepBff();
const STAPPEN = 'GET /api/teamwerkvoorraad/stappen';
const ONDERZOEK = 'GET /api/teams/noord/stappen/onderzoek';

const cellen = async (tabel: string | RegExp) =>
  within(await screen.findByRole('table', { name: tabel }))
    .getAllByRole('row')
    .slice(1)
    .map((rij) =>
      within(rij)
        .getAllByRole('cell')
        .map((cel) => cel.lastChild?.textContent),
    );
const open = (pad: string) => {
  window.history.replaceState({}, '', pad);
  render(<App />);
};
const gevraagd = () => bff.verzoeken.map((v) => v.pad).filter((pad) => pad.startsWith('/api/te'));

beforeEach(() => bff.ingelogd(teamleider));

describe('de aantallen per stap (`/team/waar-ligt-het-werk`)', () => {
  it('per stap op wie het wacht, hoeveel zaken en de langst wachtende', async () => {
    bff.routes[STAPPEN] = ok(stappenVanEenTeam);
    open('/team/waar-ligt-het-werk');

    expect(await cellen('Team Noord')).toEqual([
      ['Toewijzen, Team Noord', 'teamleider', '3', '4 dagen'],
      ['Onderzoek, Team Noord', 'consulent', '21', '38 dagen'],
      ['Aanvraag doen, Team Noord', 'inwoner', '9', '52 dagen'],
      ['Taak afhandelen, Team Noord', 'consulent', '2', '6 dagen'],
      ['Besluit voorbereiden, Team Noord', 'consulent', '6', '11 dagen'],
      ['Toetsen, Team Noord', 'toetser', '2', '3 dagen'],
      ['Vaststellen, Team Noord', 'besluitvormer', '5', '9 dagen'],
      ['Versturen per post, Team Noord', 'consulent', '1', '1 dag'],
      ['Antwoord van de aanbieder', 'aanbieder', '0', 'geen'],
    ]);
    // Alleen de aantallen: de zaken en de namen van de consulenten vraagt het scherm niet op.
    expect(gevraagd()).toEqual(['/api/teamwerkvoorraad/stappen']);
  });

  it('een tabblad naast de meldingen, met de peildatum mee', async () => {
    bff.routes[STAPPEN] = ok(stappenVanEenTeam);
    open('/team/waar-ligt-het-werk?peildatum=2026-11-16');

    const tabs = within(await screen.findByRole('navigation', { name: 'Onderdelen van de teamwerkvoorraad' }));
    expect(tabs.getByRole('link', { name: 'Waar ligt het werk' }).getAttribute('aria-current')).toBe('page');
    expect(tabs.getByRole('link', { name: 'Meldingen' }).getAttribute('href')).toBe('/team?peildatum=2026-11-16');
    expect(screen.getByRole('link', { name: 'Onderzoek, Team Noord' }).getAttribute('href')).toBe(
      '/team/waar-ligt-het-werk/noord/onderzoek?peildatum=2026-11-16',
    );
    expect(gevraagd()).toEqual(['/api/teamwerkvoorraad/stappen?peildatum=2026-11-16']);
    expect(document.title).toBe('Teamwerkvoorraad, waar ligt het werk · Werkplek');
  });

  it('per eigen team een tabel; een lege stap is geen link', async () => {
    bff.routes[STAPPEN] = ok(stappenVanTweeTeams);
    open('/team/waar-ligt-het-werk');

    expect((await cellen('Team Zuid'))[0]).toEqual(['Toewijzen, Team Zuid', 'teamleider', '1', '0 dagen']);
    expect(within(screen.getByRole('table', { name: 'Team Zuid' })).getAllByRole('link')).toHaveLength(1);
    expect(screen.queryByText('Toetsen')).toBeNull();
  });

  it('zonder team: een zin', async () => {
    bff.routes[STAPPEN] = ok(stappenZonderTeam);
    open('/team/waar-ligt-het-werk');
    expect(await screen.findByText('Je bent van geen enkel team de teamleider.')).toBeDefined();
  });

  it('mislukt het ophalen, of komt er een veld bij zoals een naam: een fout, geen tabel, en de tabbladen blijven', async () => {
    const [team] = stappenVanEenTeam.teams;
    bff.routes[STAPPEN] = ok({ ...stappenVanEenTeam, teams: [{ ...team, consulent: 'C-15' }] });
    open('/team/waar-ligt-het-werk');
    expect((await screen.findByRole('alert')).textContent).toMatch(/^De aantallen per stap konden niet/);
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByRole('link', { name: 'Meldingen' })).toBeDefined();
  });

  it('een consulent zonder de rol teamleider: geen toegang, en geen verzoek', async () => {
    bff.ingelogd(consulent);
    open('/team/waar-ligt-het-werk');
    expect(await screen.findByRole('heading', { name: 'Geen toegang tot dit scherm' })).toBeDefined();
    expect(gevraagd()).toEqual([]);
  });
});

describe('de zaken in één stap (`/team/waar-ligt-het-werk/:team/:stap`)', () => {
  it('de langst wachtende bovenaan, met de termijn en zonder consulent', async () => {
    bff.routes[ONDERZOEK] = ok(inOnderzoek);
    open('/team/waar-ligt-het-werk/noord/onderzoek');

    expect(await screen.findByRole('heading', { level: 1, name: 'Onderzoek, Team Noord' })).toBeDefined();
    const rijen = await cellen(/^Zaken in deze stap/);
    expect(rijen.map((r) => [r[0], r[1], r[3]])).toEqual([
      ['2026-000003', '38 dagen', '13 november 2026'],
      ['2026-000002', '12 dagen', '23 november 2026'],
      ['2026-000001', '1 dag', '14 december 2026'],
    ]);
    expect(screen.getAllByRole('columnheader').map((k) => k.textContent)).toEqual([
      'Zaak',
      'Ligt hier',
      'Termijn',
      'Uiterlijk',
    ]);
    expect(screen.getByRole('link', { name: 'Terug naar waar het werk ligt' }).getAttribute('href')).toBe(
      '/team/waar-ligt-het-werk',
    );
  });

  it('een afgeronde zaak heeft geen termijn meer', async () => {
    bff.routes['GET /api/teams/noord/stappen/antwoord'] = ok(bijDeAanbieder);
    open('/team/waar-ligt-het-werk/noord/antwoord');
    expect(await cellen(/^Zaken in deze stap/)).toEqual([['2026-000008', '5 dagen', 'Geen termijn', 'Geen termijn']]);
    expect(screen.getByText('1 zaak, de langst wachtende bovenaan')).toBeDefined();
  });

  it('bladeren per vijftien, zonder nieuw verzoek', async () => {
    bff.routes['GET /api/teams/noord/stappen/aanvraag'] = ok(veelBijDeInwoner);
    open('/team/waar-ligt-het-werk/noord/aanvraag');
    expect(await cellen(/^Zaken in deze stap/)).toHaveLength(15);
    fireEvent.click(screen.getByRole('button', { name: 'Volgende' }));
    expect(await cellen(/^Zaken in deze stap/)).toHaveLength(3);
    expect(gevraagd()).toEqual(['/api/teams/noord/stappen/aanvraag']);
  });

  it('intussen leeg: dat staat er', async () => {
    bff.routes['GET /api/teams/noord/stappen/toetsen'] = ok(niemandWacht);
    open('/team/waar-ligt-het-werk/noord/toetsen');
    expect(await screen.findByText('Er liggen geen zaken meer in deze stap.')).toBeDefined();
  });

  it.each([
    ['een team waarvan je geen teamleider bent (404)', 'onderzoek', 404, /^Deze stap is niet gevonden/],
    ['een storing', 'onderzoek', 500, /^De zaken in deze stap konden niet/],
  ])('%s', async (_omschrijving, stap, status, tekst) => {
    bff.routes[ONDERZOEK] = () => ({ status });
    open(`/team/waar-ligt-het-werk/noord/${stap}`);
    expect((await screen.findByRole('alert')).textContent).toMatch(tekst);
  });

  it('een onbekende stap in het adres: niet gevonden, zonder verzoek', async () => {
    open('/team/waar-ligt-het-werk/noord/koffie');
    expect((await screen.findByRole('alert')).textContent).toMatch(/^Deze stap is niet gevonden/);
    expect(gevraagd()).toEqual([]);
  });
});
