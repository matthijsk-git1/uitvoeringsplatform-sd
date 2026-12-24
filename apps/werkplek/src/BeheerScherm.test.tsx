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
// zegt dat in woorden op de vaste plek bovenaan. Na elke wijziging haalt het teams en medewerkers opnieuw op.

const bff = gebruikNepBff();

const NOORD = beheerTeams.teams[1];
const FATIMA = '1a2b3c4d-0000-4000-8000-000000000002';
const DAAN = '1a2b3c4d-0000-4000-8000-000000000003';
const TARA = '1a2b3c4d-0000-4000-8000-000000000001';
const ZONDER_NAAM = '1a2b3c4d-0000-4000-8000-000000000004';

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
  it('per team de leden op naam, ID en rol; een lid zonder naam zegt dat; een team zonder leden ook', async () => {
    render(<App />);

    const noord = await screen.findByRole('region', { name: 'Team Noord' });
    const rijen = within(within(noord).getByRole('table', { name: 'Leden van Team Noord' })).getAllByRole('row');
    expect(rijen.slice(1).map((r) => within(r).getAllByRole('cell').slice(0, 3).map(celtekst))).toEqual([
      ['Fatima Synthetisch', FATIMA, 'consulent'],
      ['Tara Synthetisch', TARA, 'teamleider'],
      ['(geen naam)', ZONDER_NAAM, 'consulent'],
    ]);
    const anker = screen.getByRole('region', { name: 'Anker' });
    expect(within(anker).getByText('Dit team heeft nog geen leden.')).toBeTruthy();
  });

  it('nog geen teams: dat staat er, en een team aanmaken kan', async () => {
    bff.routes['GET /api/beheer/teams'] = ok(geenTeams);
    render(<App />);
    expect(await screen.findByText('Er zijn nog geen teams.')).toBeTruthy();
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
    await waitFor(() => expect(document.activeElement?.contains(screen.getByRole('status'))).toBe(true));
  });

  it('AUD-017: het scherm zegt vooraf dat een nieuw team nog geen zaken krijgt', async () => {
    render(<App />);
    await formulier('Team aanmaken');
    const kaart = screen.getByRole('region', { name: 'Team aanmaken' });

    expect(within(kaart).getByText(/Een nieuw team krijgt nog geen zaken/).textContent).toBe(
      'Een nieuw team krijgt nog geen zaken. Nieuwe meldingen en aanvragen komen altijd bij het vaste team van de Wmo of van Jeugd, en een zaak kan nog niet naar een ander team.',
    );
  });

  it('een team van Jeugd aanmaken: het domein gaat mee (ADR-0042)', async () => {
    bff.routes['POST /api/beheer/teams'] = () => ({ status: 201, lichaam: {} });
    render(<App />);
    const f = await formulier('Team aanmaken');
    typ(within(f).getByRole('textbox', { name: 'Naam van het nieuwe team' }), 'Jeugd Oost');
    fireEvent.click(within(f).getByRole('radio', { name: 'Jeugd' }));
    fireEvent.click(within(f).getByRole('button', { name: 'Team aanmaken' }));

    expect(await screen.findByText('Jeugd Oost is aangemaakt, nog zonder leden.')).toBeTruthy();
    expect(lichaamVan('POST', '/api/beheer/teams')).toEqual({ naam: 'Jeugd Oost', domein: 'jeugd' });
  });

  it('elk team noemt zijn domein en biedt alleen de rollen van dat domein aan (ADR-0042)', async () => {
    bff.routes['GET /api/beheer/teams'] = ok(teamsVanTweeDomeinen);
    render(<App />);
    const rollen = async (team: string) =>
      within(within(await formulier(`Lid toevoegen aan ${team}`)).getByRole('combobox', { name: 'Rol in het team' }))
        .getAllByRole('option')
        .map((o) => o.textContent);

    expect(await rollen('Team Jeugd')).toEqual(['Kies een rol', 'Jeugdconsulent', 'Jeugdteamleider']);
    expect(await rollen('Team Noord')).toEqual(['Kies een rol', 'Consulent', 'Teamleider']);
    expect(within(screen.getByRole('region', { name: 'Team Jeugd' })).getByText('Domein: Jeugd.')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Team Noord' })).getByText('Domein: Wmo.')).toBeTruthy();
  });

  it('een lege naam: het scherm stuurt het toch, en zegt wat de API weigert (422)', async () => {
    bff.routes['POST /api/beheer/teams'] = ongeldig('naam ongeldig');
    render(<App />);
    const f = await formulier('Team aanmaken');

    fireEvent.click(within(f).getByRole('button', { name: 'Team aanmaken' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Er is niets veranderd. Vul een naam in van 1 tot 200 tekens.');
    expect(lichaamVan('POST', '/api/beheer/teams')).toEqual({ naam: '', domein: 'wmo' });
  });

  it('een team hernoemen', async () => {
    bff.routes['PUT /api/beheer/teams/noord/naam'] = ok({ ...NOORD, naam: 'Team Noord-West' });
    render(<App />);
    const f = await formulier('Naam van Team Noord wijzigen');

    typ(within(f).getByRole('textbox', { name: 'Nieuwe naam van het team' }), 'Team Noord-West');
    fireEvent.click(within(f).getByRole('button', { name: 'Naam wijzigen' }));

    expect(await screen.findByText('Team Noord heet nu Team Noord-West.')).toBeTruthy();
  });

  it('een lid toevoegen: de medewerker op naam en ID, met een rol', async () => {
    bff.routes['POST /api/beheer/teams/noord/leden'] = ok(NOORD);
    render(<App />);
    const f = await formulier('Lid toevoegen aan Team Noord');
    const medewerker = within(f).getByRole('combobox', { name: 'Medewerker' });
    expect(within(medewerker).getByRole('option', { name: `Daan Synthetisch (${DAAN})` })).toBeTruthy();

    kies(medewerker, DAAN);
    kies(within(f).getByRole('combobox', { name: 'Rol in het team' }), 'consulent');
    fireEvent.click(within(f).getByRole('button', { name: 'Lid toevoegen' }));

    expect(await screen.findByText('Daan Synthetisch is consulent in Team Noord.')).toBeTruthy();
    expect(lichaamVan('POST', '/api/beheer/teams/noord/leden')).toEqual({ medewerker: DAAN, rol: 'consulent' });
  });

  it('twee leden met dezelfde naam: elk met het ID in de rij en in de naam van de knop', async () => {
    const tweede = '1a2b3c4d-0000-4000-8000-0000000000f2';
    bff.routes['GET /api/beheer/teams'] = ok({
      teams: [
        {
          ...NOORD,
          leden: [
            { medewerker: FATIMA, naam: 'Fatima Synthetisch', rol: 'consulent' },
            { medewerker: tweede, naam: 'Fatima Synthetisch', rol: 'consulent' },
          ],
        },
      ],
    });
    bff.routes['POST /api/beheer/teams/noord/leden/beeindigen'] = ok(NOORD);
    render(<App />);
    const leden = await screen.findByRole('table', { name: 'Leden van Team Noord' });
    expect(within(leden).getByText(FATIMA)).toBeTruthy();
    expect(within(leden).getByText(tweede)).toBeTruthy();

    fireEvent.click(
      within(leden).getByRole('button', {
        name: `Lidmaatschap beëindigen van Fatima Synthetisch (${tweede}) als consulent in Team Noord`,
      }),
    );

    await waitFor(() =>
      expect(lichaamVan('POST', '/api/beheer/teams/noord/leden/beeindigen')).toEqual({
        medewerker: tweede,
        rol: 'consulent',
      }),
    );
  });

  it('een lidmaatschap beëindigen', async () => {
    bff.routes['POST /api/beheer/teams/noord/leden/beeindigen'] = ok(NOORD);
    render(<App />);
    fireEvent.click(
      await screen.findByRole('button', {
        name: `Lidmaatschap beëindigen van Fatima Synthetisch (${FATIMA}) als consulent in Team Noord`,
      }),
    );

    expect(await screen.findByText('Fatima Synthetisch is geen consulent meer in Team Noord.')).toBeTruthy();
    expect(lichaamVan('POST', '/api/beheer/teams/noord/leden/beeindigen')).toEqual({
      medewerker: FATIMA,
      rol: 'consulent',
    });
  });

  it.each([
    ['nog werk in dit team', /nog meldingen of aanvragen die niet zijn afgerond/],
    ['laatste teamleider', /laatste teamleider van het team/],
  ])('beëindigen geweigerd (%s): de reden in woorden', async (reden, tekst) => {
    bff.routes['POST /api/beheer/teams/noord/leden/beeindigen'] = ongeldig(reden);
    render(<App />);
    fireEvent.click(
      await screen.findByRole('button', {
        name: `Lidmaatschap beëindigen van Fatima Synthetisch (${FATIMA}) als consulent in Team Noord`,
      }),
    );

    expect((await screen.findByRole('alert')).textContent).toMatch(tekst);
  });

  it('even bezet (503): niets veranderd, met wanneer opnieuw', async () => {
    bff.routes['PUT /api/beheer/teams/noord/naam'] = () => ({ status: 503, headers: { 'Retry-After': '2' } });
    render(<App />);
    const f = await formulier('Naam van Team Noord wijzigen');
    typ(within(f).getByRole('textbox', { name: 'Nieuwe naam van het team' }), 'X');
    fireEvent.click(within(f).getByRole('button', { name: 'Naam wijzigen' }));

    expect((await screen.findByRole('alert')).textContent).toMatch(/even bezet.*over 2 seconden opnieuw/);
  });
});

describe('de medewerkers', () => {
  it('op naam met het ID van het account', async () => {
    render(<App />);
    const tabel = await screen.findByRole('table', { name: 'Medewerkers' });
    expect(within(tabel).getByText(DAAN)).toBeTruthy();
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

    expect((await screen.findByRole('alert')).textContent).toMatch(/niet de vorm van een account-ID/);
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
