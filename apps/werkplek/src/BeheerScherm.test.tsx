import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { celtekst } from './test/celtekst';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { beheerTeams, geenTeams, teamsVanTweeDomeinen } from './voorbeelden/beheer';
import { beheerMedewerkers } from './voorbeelden/beheer-medewerkers';
import { beheerder, consulent, teamleider } from './voorbeelden/ik';

// Teams en medewerkers op `/beheer` (R-023, ADR-0035; plan-beheer-teams-en-medewerkers.md, stap 5). Alleen voor de
// rol beheerder, ook als startscherm. Het scherm toetst niets zelf: de API weigert met een vaste reden en het scherm
// zegt dat in woorden bij het formulier waar het misging (AUD-075). Na elke wijziging haalt het teams en medewerkers
// opnieuw op. De pagina van één team: `BeheerTeamScherm.test.tsx`.

const bff = gebruikNepBff();

const FATIMA = '1a2b3c4d-0000-4000-8000-000000000002';
const DAAN = '1a2b3c4d-0000-4000-8000-000000000003';

const ongeldig =
  (reden: string): Route =>
  () => ({
    status: 422,
    lichaam: { message: `Ongeldige invoer: ${reden}`, error: 'Unprocessable Entity', statusCode: 422, reden },
  });

const formulier = (naam: string) => screen.findByRole('form', { name: naam });
const kies = (veld: HTMLElement, waarde: string) => fireEvent.change(veld, { target: { value: waarde } });
const typ = (veld: HTMLElement, waarde: string) => fireEvent.change(veld, { target: { value: waarde } });
const lichaamVan = (methode: string, pad: string) =>
  bff.verzoeken.find((v) => v.methode === methode && v.pad === pad)?.body;

beforeEach(() => {
  bff.ingelogd(beheerder);
  bff.routes['GET /api/beheer/teams'] = ok(beheerTeams);
  bff.routes['GET /api/beheer/medewerkers'] = ok(beheerMedewerkers);
  window.history.replaceState({}, '', '/beheer');
});

describe('wie het ziet', () => {
  it('de beheerder: in de kop als huidig scherm, met de doelbalk toegang inrichten', async () => {
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Teams en medewerkers' })).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Teams en medewerkers' });
    expect(link.getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Doel: toegang inrichten.')).toBeTruthy();
    // Beheer hoort bij geen domein (AUD-075).
    expect(screen.getByText('Vlietdorp · Beheer')).toBeTruthy();
    // Geen links naar schermen van een consulent of teamleider.
    expect(screen.queryByRole('link', { name: 'Mijn werkvoorraad' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Teamwerkvoorraad' })).toBeNull();
  });

  it('de beheerder op het startadres: ook dit scherm', async () => {
    window.history.replaceState({}, '', '/');
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Teams en medewerkers' })).toBeTruthy();
  });

  it.each([
    ['een consulent', consulent],
    ['een teamleider', teamleider],
  ])('%s: geen link en geen scherm; de werkplek vraagt de API niets', async (_omschrijving, ik) => {
    bff.ingelogd(ik);
    render(<App />);

    expect(await screen.findByText('Dit scherm is er niet voor jouw rol.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Teams en medewerkers' })).toBeNull();
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/beheer'))).toEqual([]);
  });

  it('een 403 van de API: de vaste zin, geen formulieren', async () => {
    bff.routes['GET /api/beheer/teams'] = () => ({ status: 403 });
    render(<App />);
    expect(await screen.findByText('Alleen een beheerder kan teams en medewerkers beheren.')).toBeTruthy();
    expect(screen.queryByRole('form', { name: 'Team aanmaken' })).toBeNull();
  });

  it('niet op te halen: een fout, geen formulieren', async () => {
    bff.routes['GET /api/beheer/medewerkers'] = () => ({ status: 500 });
    render(<App />);
    expect(await screen.findByText(/konden niet worden opgehaald/)).toBeTruthy();
  });
});

describe('de teams', () => {
  const rijen = () =>
    within(screen.getByRole('table', { name: 'Teams' }))
      .getAllByRole('row')
      .slice(1)
      .map((r) => within(r).getAllByRole('cell').map(celtekst));
  const zoekveld = () => screen.findByRole('searchbox', { name: 'Zoek een team' });

  beforeEach(() => {
    bff.routes['GET /api/beheer/teams'] = ok({
      teams: [...beheerTeams.teams, ...teamsVanTweeDomeinen.teams.filter((t) => t.domein === 'jeugd')],
    });
  });

  it('elk team met domein, teamleider, het aantal leden en of het nieuwe zaken krijgt, en een link naar de eigen pagina', async () => {
    render(<App />);
    await zoekveld();

    expect(rijen()).toEqual([
      ['Anker', 'Wmo', 'Geen', '0', 'Nee'],
      ['Team Noord', 'Wmo', 'Tara Synthetisch', '3', 'Ja'],
      ['Team Jeugd', 'Jeugd', 'Joost Synthetisch', '2', 'Ja'],
    ]);
    expect(screen.getByRole('link', { name: 'Team Noord' }).getAttribute('href')).toBe('/beheer/teams/noord');
    // De formulieren van een team staan op zijn eigen pagina (AUD-075).
    expect(screen.queryByRole('form', { name: /^Lid toevoegen/ })).toBeNull();
  });

  it.each([
    ['op de naam van het team', 'noord', ['Team Noord'], '1 van de 3 teams.'],
    ['op een deel, zonder op hoofdletters te letten', ' TEAM ', ['Team Noord', 'Team Jeugd'], '2 van de 3 teams.'],
    ['op de naam van een lid', 'jasmijn', ['Team Jeugd'], '1 van de 3 teams.'],
    ['zonder accenten', 'nóórd', ['Team Noord'], '1 van de 3 teams.'],
  ])('zoeken %s; een schermlezer hoort hoeveel er over zijn', async (_omschrijving, zoek, namen, telling) => {
    render(<App />);
    typ(await zoekveld(), zoek);

    expect(rijen().map(([naam]) => naam)).toEqual(namen);
    expect(screen.getAllByRole('status').some((s) => s.textContent === telling)).toBe(true);
    // Zoeken gebeurt in de lijst die er al is.
    expect(bff.verzoeken.filter((v) => v.pad === '/api/beheer/teams')).toHaveLength(1);
  });

  it('niets gevonden: dat staat er, zonder lege tabel; een leeg zoekveld toont weer alles', async () => {
    render(<App />);
    typ(await zoekveld(), 'zuid');
    expect(screen.getByText('Geen team gevonden.')).toBeTruthy();
    expect(screen.queryByRole('table', { name: 'Teams' })).toBeNull();

    typ(await zoekveld(), '');
    expect(rijen()).toHaveLength(3);
    expect(screen.queryByText(/van de 3 teams/)).toBeNull();
  });

  it('nog geen teams: dat staat er, en een team aanmaken kan', async () => {
    bff.routes['GET /api/beheer/teams'] = ok(geenTeams);
    render(<App />);
    expect(await screen.findByText('Er zijn nog geen teams.')).toBeTruthy();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(await formulier('Team aanmaken')).toBeTruthy();
  });

  it('een team aanmaken: de naam naar de API, de bevestiging, en alles opnieuw opgehaald', async () => {
    bff.routes['POST /api/beheer/teams'] = () => ({
      status: 201,
      lichaam: { id: 't-1', naam: 'Team Oost', domein: 'wmo', leden: [] },
    });
    render(<App />);
    const f = await formulier('Team aanmaken');
    const voor = bff.verzoeken.filter((v) => v.pad === '/api/beheer/teams').length;

    typ(within(f).getByRole('textbox', { name: 'Naam van het nieuwe team' }), 'Team Oost');
    fireEvent.click(within(f).getByRole('button', { name: 'Team aanmaken' }));

    expect(await screen.findByText('Team Oost is aangemaakt, nog zonder leden.')).toBeTruthy();
    expect(lichaamVan('POST', '/api/beheer/teams')).toEqual({ naam: 'Team Oost', domein: 'wmo' });
    expect(bff.verzoeken.filter((v) => v.methode === 'GET' && v.pad === '/api/beheer/teams').length).toBe(voor + 1);
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Team Oost is aangemaakt, nog zonder leden.'));
  });

  it('AUD-017: het scherm zegt vooraf dat een nieuw team nog geen zaken krijgt', async () => {
    render(<App />);
    await formulier('Team aanmaken');
    const kaart = screen.getByRole('region', { name: 'Team aanmaken' });

    expect(within(kaart).getByText(/Een nieuw team krijgt nog geen zaken/).textContent).toBe(
      'Een nieuw team krijgt nog geen zaken. Voeg eerst een teamleider toe. Daarna kun je nieuwe meldingen of aanvragen bij het team laten binnenkomen, en kan een teamleider er zaken naartoe brengen.',
    );
  });

  it.each([
    ['Jeugd', 'jeugd'],
    ['Inkomen', 'inkomen'],
  ])('een team van %s aanmaken: het domein gaat mee (ADR-0042)', async (woord, domein) => {
    bff.routes['POST /api/beheer/teams'] = () => ({ status: 201, lichaam: {} });
    render(<App />);
    const f = await formulier('Team aanmaken');
    typ(within(f).getByRole('textbox', { name: 'Naam van het nieuwe team' }), 'Team Oost');
    fireEvent.click(within(f).getByRole('radio', { name: woord }));
    fireEvent.click(within(f).getByRole('button', { name: 'Team aanmaken' }));

    expect(await screen.findByText('Team Oost is aangemaakt, nog zonder leden.')).toBeTruthy();
    expect(lichaamVan('POST', '/api/beheer/teams')).toEqual({ naam: 'Team Oost', domein });
  });

  it('een lege naam: het scherm stuurt het toch, en zegt wat de API weigert (422)', async () => {
    bff.routes['POST /api/beheer/teams'] = ongeldig('naam ongeldig');
    render(<App />);
    const f = await formulier('Team aanmaken');

    fireEvent.click(within(f).getByRole('button', { name: 'Team aanmaken' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Er is niets veranderd. Vul een naam in van 1 tot 200 tekens.');
    // De fout staat bij het formulier en bij het veld, met de focus op het veld (AUD-075).
    expect(f.contains(alert)).toBe(true);
    const veld = within(f).getByRole('textbox', { name: 'Naam van het nieuwe team' });
    expect(veld.getAttribute('aria-invalid')).toBe('true');
    expect(veld.getAttribute('aria-describedby')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(veld));
    expect(lichaamVan('POST', '/api/beheer/teams')).toEqual({ naam: '', domein: 'wmo' });
  });
});

describe('de medewerkers', () => {
  it('op naam met het ID van het account', async () => {
    render(<App />);
    const tabel = await screen.findByRole('table', { name: 'Medewerkers' });
    expect(within(tabel).getByText(DAAN)).toBeTruthy();
  });

  it('ook van wie nog in geen team zit, staat er of hij ooit inlogde (AUD-018)', async () => {
    render(<App />);
    const kaart = await screen.findByRole('region', { name: 'Medewerkers' });
    const rijen = within(within(kaart).getByRole('table')).getAllByRole('row').slice(1);
    expect(rijen.map((r) => within(r).getAllByRole('cell').slice(2).map(celtekst))).toEqual([
      ['Nog nooit'],
      ['Ja'],
      ['Ja'],
    ]);
    expect(within(kaart).getByText(/nog nooit inlogde/).textContent).toBe(
      'Controleer bij wie nog nooit inlogde of het ID van het account klopt.',
    );
  });

  it('een medewerker toevoegen met ID en naam', async () => {
    const nieuw = '9f8e7d6c-0000-4000-8000-00000000000a';
    bff.routes['POST /api/beheer/medewerkers'] = () => ({
      status: 201,
      lichaam: { id: nieuw, naam: 'Mila Synthetisch' },
    });
    render(<App />);
    const f = await formulier('Medewerker toevoegen');

    typ(within(f).getByRole('textbox', { name: 'ID van het account' }), nieuw);
    typ(within(f).getByRole('textbox', { name: 'Naam' }), 'Mila Synthetisch');
    fireEvent.click(within(f).getByRole('button', { name: 'Medewerker toevoegen' }));

    expect(await screen.findByText(`Mila Synthetisch is toegevoegd met het ID ${nieuw}.`)).toBeTruthy();
    expect(lichaamVan('POST', '/api/beheer/medewerkers')).toEqual({ id: nieuw, naam: 'Mila Synthetisch' });
  });

  it('een ID dat geen account-ID is (400): zegt welke vorm', async () => {
    bff.routes['POST /api/beheer/medewerkers'] = () => ({ status: 400, lichaam: { message: 'Ongeldig verzoek' } });
    render(<App />);
    const f = await formulier('Medewerker toevoegen');
    typ(within(f).getByRole('textbox', { name: 'ID van het account' }), 'fatima');
    fireEvent.click(within(f).getByRole('button', { name: 'Medewerker toevoegen' }));

    expect((await within(f).findByRole('alert')).textContent).toMatch(/niet de vorm van een account-ID/);
    const veld = within(f).getByRole('textbox', { name: 'ID van het account' });
    await waitFor(() => expect(document.activeElement).toBe(veld));
  });

  it('even bezet (503): niets veranderd, met wanneer opnieuw', async () => {
    bff.routes[`PUT /api/beheer/medewerkers/${FATIMA}/naam`] = () => ({ status: 503, headers: { 'Retry-After': '2' } });
    render(<App />);
    const f = await formulier('Naam van een medewerker wijzigen');
    kies(within(f).getByRole('combobox', { name: 'Medewerker' }), FATIMA);
    fireEvent.click(within(f).getByRole('button', { name: 'Naam wijzigen' }));

    expect((await within(f).findByRole('alert')).textContent).toMatch(/even bezet.*over 2 seconden opnieuw/);
  });

  it('de naam van een medewerker wijzigen', async () => {
    bff.routes[`PUT /api/beheer/medewerkers/${FATIMA}/naam`] = ok({ id: FATIMA, naam: 'Fatma Synthetisch' });
    render(<App />);
    const f = await formulier('Naam van een medewerker wijzigen');
    kies(within(f).getByRole('combobox', { name: 'Medewerker' }), FATIMA);
    typ(within(f).getByRole('textbox', { name: 'Nieuwe naam' }), 'Fatma Synthetisch');
    fireEvent.click(within(f).getByRole('button', { name: 'Naam wijzigen' }));

    expect(await screen.findByText('Fatima Synthetisch heet nu Fatma Synthetisch.')).toBeTruthy();
  });
});
