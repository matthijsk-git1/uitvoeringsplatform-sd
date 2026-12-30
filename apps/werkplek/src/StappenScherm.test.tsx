import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import { consulent, inkomensteamleider, jeugdteamleider, teamleider } from './voorbeelden/ik';
import {
  stappenVanBijstand,
  stappenVanEenTeam,
  stappenVanJeugd,
  stappenVanTweeTeams,
  stappenZonderTeam,
} from './voorbeelden/stappen';
import {
  bijDeAanbieder,
  bijJeugdInVoorbereiding,
  inOnderzoek,
  niemandWacht,
  veelBijDeInwoner,
  wachtOpStukken,
} from './voorbeelden/zaken-in-stap';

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
const gevraagd = () => bff.verzoeken.map((v) => v.pad).filter((pad) => pad.includes('/te'));

beforeEach(() => bff.ingelogd(teamleider));

describe('de aantallen per stap (`/team/waar-ligt-het-werk`)', () => {
  it('per stap op wie het wacht, hoeveel zaken en de langst wachtende', async () => {
    bff.routes[STAPPEN] = ok(stappenVanEenTeam);
    open('/team/waar-ligt-het-werk');

    expect(await cellen('Team Noord')).toEqual([
      ['Toewijzen, Team Noord', 'teamleider', '3', '4 dagen', '1 dag, 9 van de 10 binnen 4 dagen'],
      ['Onderzoek, Team Noord', 'consulent', '21', '38 dagen', '24 dagen, 9 van de 10 binnen 41 dagen'],
      ['Aanvraag doen, Team Noord', 'inwoner', '9', '52 dagen', '8 dagen, 9 van de 10 binnen 30 dagen'],
      ['Taak afhandelen, Team Noord', 'consulent', '2', '6 dagen', 'telt bij de andere stappen'],
      ['Besluit voorbereiden, Team Noord', 'consulent', '6', '11 dagen', '5 dagen, 9 van de 10 binnen 12 dagen'],
      ['Toetsen, Team Noord', 'toetser', '2', '3 dagen', '2 dagen, 9 van de 10 binnen 4 dagen'],
      ['Vaststellen, Team Noord', 'besluitvormer', '5', '9 dagen', '2 dagen, 9 van de 10 binnen 7 dagen'],
      ['Versturen per post, Team Noord', 'consulent', '1', '1 dag', 'te weinig zaken'],
      ['Antwoord van de aanbieder', 'aanbieder', '0', 'geen', '3 dagen, 9 van de 10 binnen 6 dagen'],
    ]);
    // Alleen de aantallen: de zaken en de namen van de consulenten vraagt het scherm niet op.
    expect(gevraagd()).toEqual(['/api/teamwerkvoorraad/stappen']);
  });

  it('bovenaan de hele doorlooptijd van wat klaar is, gesplitst in gemeente en inwoner', async () => {
    bff.routes[STAPPEN] = ok(stappenVanTweeTeams);
    open('/team/waar-ligt-het-werk');
    expect(await cellen('Team Noord, doorlooptijd van 23 zaken')).toEqual([
      ['Hele doorlooptijd', '46 dagen, 9 van de 10 binnen 78 dagen'],
      ['Daarvan bij de gemeente', '37 dagen, 9 van de 10 binnen 55 dagen'],
      ['Daarvan bij de inwoner', '8 dagen, 9 van de 10 binnen 30 dagen'],
    ]);
    // Te weinig zaken: ook niet hoeveel het er waren.
    expect(await cellen('Team Zuid, doorlooptijd')).toEqual([['Hele doorlooptijd', 'te weinig zaken']]);
    expect(screen.getByText(/^“Duurde meestal” gaat over zaken die klaar kwamen sinds 17 augustus 2026/)).toBeDefined();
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

    expect((await cellen('Team Zuid'))[0]).toEqual([
      'Toewijzen, Team Zuid',
      'teamleider',
      '1',
      '0 dagen',
      'te weinig zaken',
    ]);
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

describe('bij Jeugd en bijzondere bijstand (R-084 van jeugd, R-085 van inkomen)', () => {
  it.each([
    ['Jeugd', jeugdteamleider, '/jeugd/team', '/api/jeugd/teams', stappenVanJeugd, 'Teamwerkvoorraad Jeugd'],
    [
      'bijzondere bijstand',
      inkomensteamleider,
      '/bijstand/team',
      '/api/inkomen/teams',
      stappenVanBijstand,
      'Teamwerkvoorraad bijzondere bijstand',
    ],
  ])('%s: de eigen stappen, onder het eigen adres', async (_domein, ik, pad, api, overzicht, titel) => {
    bff.ingelogd(ik);
    bff.routes[`GET ${api}/stappen`] = ok(overzicht);
    open(`${pad}/waar-ligt-het-werk`);

    const [team] = overzicht.teams;
    const tabel = await screen.findByRole('table', { name: team?.naam ?? '' });
    expect(document.title).toBe(`${titel}, waar ligt het werk · Werkplek`);
    expect(within(tabel).getAllByRole('row')).toHaveLength((team?.stappen.length ?? 0) + 1);
    expect(
      within(tabel)
        .getByRole('link', { name: /^Besluit voorbereiden/ })
        .getAttribute('href'),
    ).toBe(`${pad}/waar-ligt-het-werk/${team?.id}/voorbereiden`);
    expect(screen.getByRole('link', { name: 'Aanvragen' }).getAttribute('href')).toBe(pad);
    expect(gevraagd()).toEqual([`${api}/stappen`]);
  });

  it('Jeugd: geen tijd bij de inwoner, want daar wacht geen stap op', async () => {
    bff.ingelogd(jeugdteamleider);
    bff.routes['GET /api/jeugd/teams/stappen'] = ok(stappenVanJeugd);
    open('/jeugd/team/waar-ligt-het-werk');
    expect(await cellen('Team Jeugd, doorlooptijd van 11 zaken')).toEqual([
      ['Hele doorlooptijd', '28 dagen, 9 van de 10 binnen 47 dagen'],
    ]);
  });

  it('bijzondere bijstand: wie wacht op stukken en op de betaling', async () => {
    bff.ingelogd(inkomensteamleider);
    bff.routes['GET /api/inkomen/teams/stappen'] = ok(stappenVanBijstand);
    open('/bijstand/team/waar-ligt-het-werk');
    const rijen = await cellen('Team Inkomen');
    expect(rijen).toContainEqual([
      'Stukken aanleveren, Team Inkomen',
      'inwoner',
      '3',
      '17 dagen',
      '10 dagen, 9 van de 10 binnen 21 dagen',
    ]);
    expect(rijen).toContainEqual([
      'Betalen, Team Inkomen',
      'uitkeringsadministrateur',
      '4',
      '9 dagen',
      '4 dagen, 9 van de 10 binnen 8 dagen',
    ]);
  });

  it('zolang de inwoner stukken aanlevert, staat de termijn stil', async () => {
    bff.ingelogd(inkomensteamleider);
    bff.routes['GET /api/inkomen/teams/inkomen/stappen/stukken'] = ok(wachtOpStukken);
    open('/bijstand/team/waar-ligt-het-werk/inkomen/stukken');
    expect(await cellen(/^Zaken in deze stap/)).toEqual([
      ['2027-000012', '17 dagen', 'staat stil, wacht op stukken', 'nog niet bekend'],
    ]);
    expect(screen.getByRole('link', { name: 'Terug naar waar het werk ligt' }).getAttribute('href')).toBe(
      '/bijstand/team/waar-ligt-het-werk',
    );
  });

  it('Jeugd: de beslistermijn, en onbekend als die niet te berekenen is', async () => {
    bff.ingelogd(jeugdteamleider);
    bff.routes['GET /api/jeugd/teams/jeugd/stappen/voorbereiden'] = ok(bijJeugdInVoorbereiding);
    open('/jeugd/team/waar-ligt-het-werk/jeugd/voorbereiden');
    expect((await cellen(/^Zaken in deze stap/)).map((r) => [r[0], r[1], r[3]])).toEqual([
      ['2027-000042', '26 dagen', '30 maart 2027'],
      ['2027-000043', '4 dagen', 'onbekend'],
    ]);
  });

  it('een stap van een ander domein is niet gevonden, zonder verzoek', async () => {
    bff.ingelogd(jeugdteamleider);
    open('/jeugd/team/waar-ligt-het-werk/jeugd/onderzoek');
    expect((await screen.findByRole('alert')).textContent).toMatch(/^Deze stap is niet gevonden/);
    expect(gevraagd()).toEqual([]);
  });

  it.each(['/jeugd/team/waar-ligt-het-werk', '/bijstand/team/waar-ligt-het-werk'])(
    'een teamleider van de Wmo heeft geen toegang tot %s',
    async (pad) => {
      open(pad);
      expect(await screen.findByRole('heading', { name: 'Geen toegang tot dit scherm' })).toBeDefined();
      expect(gevraagd()).toEqual([]);
    },
  );
});
