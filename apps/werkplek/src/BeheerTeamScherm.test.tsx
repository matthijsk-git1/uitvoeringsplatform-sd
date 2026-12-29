import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { celtekst } from './test/celtekst';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { beheerMedewerkers } from './voorbeelden/beheer-medewerkers';
import { teamAnker, teamInkomen, teamJeugd, teamNoord } from './voorbeelden/beheer-team';
import { beheerder, teamleider } from './voorbeelden/ik';

// Eén team op `/beheer/teams/:team` (R-023, ADR-0035, AUD-075): de leden, nieuwe zaken, de naam en de laatste wijzigingen. Het scherm
// toetst niets zelf: de API weigert met een vaste reden en het scherm zegt dat in woorden bij het formulier waar het misging. De lijst met
// teams: `BeheerScherm.test.tsx`.

const bff = gebruikNepBff();

const NOORD = teamNoord.team;
const FATIMA = '1a2b3c4d-0000-4000-8000-000000000002';
const DAAN = '1a2b3c4d-0000-4000-8000-000000000003';
const TARA = '1a2b3c4d-0000-4000-8000-000000000001';
const ZONDER_NAAM = '1a2b3c4d-0000-4000-8000-000000000004';
const LIES = '1a2b3c4d-0000-4000-8000-000000000022';

const ongeldig =
  (reden: string): Route =>
  () => ({
    status: 422,
    lichaam: { message: `Ongeldige invoer: ${reden}`, error: 'Unprocessable Entity', statusCode: 422, reden },
  });

const formulier = (naam: string) => screen.findByRole('form', { name: naam });
const kies = (veld: HTMLElement, waarde: string) => fireEvent.change(veld, { target: { value: waarde } });
const typ = (veld: HTMLElement, waarde: string) => fireEvent.change(veld, { target: { value: waarde } });
/** Klikt op beëindigen en bevestigt de vraag die dan komt (AUD-075). */
const beeindig = async (wie: string, account: string) => {
  fireEvent.click(
    await screen.findByRole('button', {
      name: `Lidmaatschap beëindigen van ${wie} (${account}) als consulent in Team Noord`,
    }),
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Ja, beëindigen' }));
};
const lichaamVan = (methode: string, pad: string) =>
  bff.verzoeken.find((v) => v.methode === methode && v.pad === pad)?.body;

/** De teams waar de BFF van weet; open er een. */
const open = (id: 'noord' | 'anker' | 'jeugd' | 'inkomen') => {
  window.history.replaceState({}, '', `/beheer/teams/${id}`);
  render(<App />);
};

beforeEach(() => {
  bff.ingelogd(beheerder);
  bff.routes['GET /api/beheer/teams/noord'] = ok(teamNoord);
  bff.routes['GET /api/beheer/teams/anker'] = ok(teamAnker);
  bff.routes['GET /api/beheer/teams/jeugd'] = ok(teamJeugd);
  bff.routes['GET /api/beheer/teams/inkomen'] = ok(teamInkomen);
  bff.routes['GET /api/beheer/medewerkers'] = ok(beheerMedewerkers);
});

describe('de pagina van een team', () => {
  it('een team van de Wmo heeft een link naar de verdeelregel; een ander team verdeelt zelf (R-076)', async () => {
    open('noord');
    const link = await screen.findByRole('link', { name: 'Verdeelregel van Team Noord bekijken of wijzigen' });
    expect(link.getAttribute('href')).toBe('/beheer/inrichting/verdeelregel/noord');
    cleanup();
    open('jeugd');
    await screen.findByRole('region', { name: 'Leden' });
    expect(screen.queryByRole('link', { name: /^Verdeelregel/ })).toBeNull();
  });

  it('de naam van het team als kop, met de weg terug; de kop van de werkplek wijst Teams en medewerkers aan', async () => {
    open('noord');

    expect(await screen.findByRole('heading', { level: 1, name: 'Team Noord' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Terug naar teams en medewerkers' }).getAttribute('href')).toBe('/beheer');
    expect(screen.getByRole('link', { name: 'Teams en medewerkers' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Doel: toegang inrichten.')).toBeTruthy();
    // Alleen dit team wordt opgehaald, niet de lijst.
    expect(bff.verzoeken.some((v) => v.pad === '/api/beheer/teams')).toBe(false);
  });

  it.each([
    [404, 'Dit team bestaat niet (meer).'],
    [400, 'Dit team bestaat niet (meer).'],
    [403, 'Alleen een beheerder kan teams en medewerkers beheren.'],
    [500, 'Het team kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.'],
  ])('een %s: %s, zonder formulieren', async (status, tekst) => {
    bff.routes['GET /api/beheer/teams/noord'] = () => ({ status });
    open('noord');
    expect((await screen.findByRole('alert')).textContent).toBe(tekst);
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('een teamleider: geen scherm, en de werkplek vraagt de API niets', async () => {
    bff.ingelogd(teamleider);
    open('noord');
    expect(await screen.findByText('Dit scherm is er niet voor jouw rol.')).toBeTruthy();
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/beheer'))).toEqual([]);
  });
});

describe('de laatste wijzigingen', () => {
  const rijen = (team: string) =>
    within(screen.getByRole('table', { name: `Laatste wijzigingen van ${team}` }))
      .getAllByRole('row')
      .slice(1)
      .map((r) => within(r).getAllByRole('cell').map(celtekst));

  it('wat, wanneer in Nederlandse tijd, en wie; zonder naam het ID, en buiten de werkplek om staat er ook', async () => {
    open('noord');
    await screen.findByRole('heading', { level: 1, name: 'Team Noord' });

    const BRAM = 'Bram Synthetisch';
    expect(rijen('Team Noord')).toEqual([
      ['Lidmaatschap van Daan Synthetisch als consulent beëindigd', '13 november 2026 om 15:20', BRAM],
      [`${ZONDER_NAAM} toegevoegd als consulent`, '12 november 2026 om 10:05', LIES],
      ['Nieuwe meldingen komen vanaf nu hier binnen', '10 november 2026 om 09:30', BRAM],
      ['Naam gewijzigd van Noord in Team Noord', '9 november 2026 om 16:00', BRAM],
      ['Fatima Synthetisch toegevoegd als consulent', '9 november 2026 om 15:45', BRAM],
      [
        'Tara Synthetisch toegevoegd als teamleider',
        '9 november 2026 om 15:40',
        'Technisch beheer, buiten de werkplek om',
      ],
      ['Team aangemaakt met de naam Noord', '9 november 2026 om 15:30', BRAM],
    ]);
    expect(screen.queryByText(/Oudere staan hier niet/)).toBeNull();
  });

  it('nieuwe zaken bij een ander team, en een team waar niets aan veranderde', async () => {
    open('anker');
    await screen.findByRole('heading', { level: 1, name: 'Anker' });
    expect(rijen('Anker').map(([wat]) => wat)).toEqual(['Nieuwe meldingen komen vanaf nu bij een ander team binnen']);
  });

  it('nog niets veranderd: dat staat er, zonder lege tabel', async () => {
    open('jeugd');
    expect(await screen.findByText('Aan dit team is niets veranderd sinds het platform dat bijhoudt.')).toBeTruthy();
  });

  it('zijn er meer, dan zegt het scherm dat dit de laatste zijn', async () => {
    bff.routes['GET /api/beheer/teams/noord'] = ok({ ...teamNoord, meer: true });
    open('noord');
    expect(await screen.findByText('Dit zijn de laatste 7 wijzigingen. Oudere staan hier niet.')).toBeTruthy();
  });

  it('na een wijziging staat ze er meteen bij: het team opnieuw opgehaald, de medewerkers niet', async () => {
    bff.routes['PUT /api/beheer/teams/noord/naam'] = ok({ ...NOORD, naam: 'Team Noord-West' });
    open('noord');
    const f = await formulier('Naam van Team Noord wijzigen');
    typ(within(f).getByRole('textbox', { name: 'Nieuwe naam van het team' }), 'Team Noord-West');
    fireEvent.click(within(f).getByRole('button', { name: 'Naam wijzigen' }));
    await screen.findByText('Team Noord heet nu Team Noord-West.');

    const opgehaald = (pad: string) => bff.verzoeken.filter((v) => v.methode === 'GET' && v.pad === pad).length;
    expect(opgehaald('/api/beheer/teams/noord')).toBe(2);
    expect(opgehaald('/api/beheer/medewerkers')).toBe(1);
  });
});

describe('de leden, nieuwe zaken en de naam', () => {
  it('per team de leden op naam, ID en rol; een lid zonder naam zegt dat', async () => {
    open('noord');

    const rijen = within(await screen.findByRole('table', { name: 'Leden van Team Noord' })).getAllByRole('row');
    expect(rijen.slice(1).map((r) => within(r).getAllByRole('cell').slice(0, 3).map(celtekst))).toEqual([
      ['Fatima Synthetisch', FATIMA, 'consulent'],
      ['Tara Synthetisch', TARA, 'teamleider'],
      ['(geen naam)', ZONDER_NAAM, 'consulent'],
    ]);
  });

  it('een team zonder leden zegt dat', async () => {
    open('anker');
    expect(await screen.findByText('Dit team heeft nog geen leden.')).toBeTruthy();
    expect(screen.queryByText(/nog nooit inlogde/)).toBeNull();
  });

  it.each([
    [
      'noord',
      'Team Noord',
      ['Ja', 'Ja', 'Nog nooit'],
      'Wie nog nooit inlogde, krijgt niet automatisch meldingen. Controleer of het ID van het account klopt.',
    ],
    // Bij Jeugd wijst de teamleider toe; daar gaat het alleen om het ID.
    [
      'jeugd',
      'Team Jeugd',
      ['Ja', 'Nog nooit'],
      'Controleer bij wie nog nooit inlogde of het ID van het account klopt.',
    ],
  ] as const)(
    'wie nog nooit inlogde, valt op, met wat dat betekent: %s (AUD-018)',
    async (id, naam, ingelogd, uitleg) => {
      open(id);
      const rijen = within(await screen.findByRole('table', { name: `Leden van ${naam}` })).getAllByRole('row');
      expect(rijen.slice(1).map((r) => within(r).getAllByRole('cell').slice(3, 4).map(celtekst))).toEqual(
        ingelogd.map((woord) => [woord]),
      );
      expect(screen.getByText(/nog nooit inlogde/).textContent).toBe(uitleg);
    },
  );

  describe('welk team nieuwe zaken krijgt (AUD-017)', () => {
    const ONTVANGEN = 'POST /api/beheer/teams/anker/nieuwe-zaken';
    const KNOP = 'Laat nieuwe meldingen bij Anker binnenkomen';
    const vraag = 'Nieuwe meldingen bij Anker laten binnenkomen?';

    it.each([
      ['noord', 'Nieuwe meldingen komen bij dit team binnen.', 0],
      ['jeugd', 'Nieuwe aanvragen komen bij dit team binnen.', 0],
      ['anker', 'Nieuwe meldingen komen niet bij dit team binnen.', 1],
    ] as const)('%s: %s', async (id, zin, knoppen) => {
      open(id);
      expect(await screen.findByText(zin)).toBeTruthy();
      expect(screen.queryAllByRole('button', { name: /^Laat nieuwe/ })).toHaveLength(knoppen);
    });

    it('eerst een vraag die zegt wat er gebeurt; ja wijzigt en haalt alles opnieuw op', async () => {
      bff.routes[ONTVANGEN] = ok({ ...teamAnker.team, ontvangtNieuweZaken: true });
      open('anker');
      fireEvent.click(await screen.findByRole('button', { name: KNOP }));

      const bevestiging = screen.getByRole('region', { name: vraag });
      expect(bevestiging.textContent).toContain('Meldingen die er al zijn, blijven waar ze zijn.');
      expect(bff.verzoeken.some((v) => v.methode === 'POST')).toBe(false);
      fireEvent.click(within(bevestiging).getByRole('button', { name: 'Ja, wijzigen' }));

      expect(await screen.findByText('Nieuwe meldingen komen vanaf nu bij Anker binnen.')).toBeTruthy();
      expect(lichaamVan('POST', '/api/beheer/teams/anker/nieuwe-zaken')).toEqual({});
      expect(screen.queryByRole('region', { name: vraag })).toBeNull();
    });

    it('annuleren verandert niets, en de focus gaat terug naar de knop', async () => {
      open('anker');
      fireEvent.click(await screen.findByRole('button', { name: KNOP }));
      fireEvent.click(screen.getByRole('button', { name: 'Annuleren' }));

      expect(bff.verzoeken.some((v) => v.methode === 'POST')).toBe(false);
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: KNOP })));
    });

    it.each([
      [
        'team zonder teamleider',
        'Dit team heeft geen teamleider, dus niemand kan het werk verdelen. Voeg eerst een teamleider toe.',
      ],
      ['domein staat uit', 'Jeugd staat bij deze gemeente nog niet aan. Dat regelt de leverancier.'],
    ])('%s: de API weigert, en het scherm zegt wat er eerst moet', async (reden, tekst) => {
      bff.routes[ONTVANGEN] = ongeldig(reden);
      open('anker');
      fireEvent.click(await screen.findByRole('button', { name: KNOP }));
      fireEvent.click(screen.getByRole('button', { name: 'Ja, wijzigen' }));

      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toBe(`Er is niets veranderd. ${tekst}`);
      expect(screen.getByRole('region', { name: 'Nieuwe meldingen' }).contains(alert)).toBe(true);
      await waitFor(() => expect(document.activeElement?.contains(alert)).toBe(true));
    });
  });

  it.each([
    ['jeugd', 'Team Jeugd', 'Domein: Jeugd.', ['Kies een rol', 'Jeugdconsulent', 'Jeugdteamleider']],
    ['inkomen', 'Team Inkomen', 'Domein: Inkomen.', ['Kies een rol', 'Inkomensconsulent', 'Inkomensteamleider']],
    ['noord', 'Team Noord', 'Domein: Wmo.', ['Kies een rol', 'Consulent', 'Teamleider']],
  ] as const)(
    '%s noemt zijn domein en biedt alleen de rollen van dat domein aan (ADR-0042)',
    async (id, naam, domein, rollen) => {
      open(id);
      const f = await formulier(`Lid toevoegen aan ${naam}`);
      const opties = within(within(f).getByRole('combobox', { name: 'Rol in het team' })).getAllByRole('option');
      expect(opties.map((o) => o.textContent)).toEqual(rollen);
      expect(screen.getByText(domein)).toBeTruthy();
    },
  );

  it('een team hernoemen', async () => {
    bff.routes['PUT /api/beheer/teams/noord/naam'] = ok({ ...NOORD, naam: 'Team Noord-West' });
    open('noord');
    const f = await formulier('Naam van Team Noord wijzigen');

    typ(within(f).getByRole('textbox', { name: 'Nieuwe naam van het team' }), 'Team Noord-West');
    fireEvent.click(within(f).getByRole('button', { name: 'Naam wijzigen' }));

    expect(await screen.findByText('Team Noord heet nu Team Noord-West.')).toBeTruthy();
  });

  it('een lid toevoegen: de medewerker op naam en ID, met een rol', async () => {
    bff.routes['POST /api/beheer/teams/noord/leden'] = ok(NOORD);
    open('noord');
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
    bff.routes['GET /api/beheer/teams/noord'] = ok({
      ...teamNoord,
      team: {
        ...NOORD,
        leden: [
          { medewerker: FATIMA, naam: 'Fatima Synthetisch', rol: 'consulent', ingelogd: true },
          { medewerker: tweede, naam: 'Fatima Synthetisch', rol: 'consulent', ingelogd: true },
        ],
      },
    });
    bff.routes['POST /api/beheer/teams/noord/leden/beeindigen'] = ok(NOORD);
    open('noord');
    const leden = await screen.findByRole('table', { name: 'Leden van Team Noord' });
    expect(within(leden).getByText(FATIMA)).toBeTruthy();
    expect(within(leden).getByText(tweede)).toBeTruthy();

    await beeindig('Fatima Synthetisch', tweede);

    await waitFor(() =>
      expect(lichaamVan('POST', '/api/beheer/teams/noord/leden/beeindigen')).toEqual({
        medewerker: tweede,
        rol: 'consulent',
      }),
    );
  });

  it('een lidmaatschap beëindigen', async () => {
    bff.routes['POST /api/beheer/teams/noord/leden/beeindigen'] = ok(NOORD);
    open('noord');
    await beeindig('Fatima Synthetisch', FATIMA);

    expect(await screen.findByText('Fatima Synthetisch is geen consulent meer in Team Noord.')).toBeTruthy();
    expect(lichaamVan('POST', '/api/beheer/teams/noord/leden/beeindigen')).toEqual({
      medewerker: FATIMA,
      rol: 'consulent',
    });
  });

  it('beëindigen vraagt eerst of je het zeker weet; annuleren verandert niets (AUD-075)', async () => {
    open('noord');
    const knop = await screen.findByRole('button', {
      name: `Lidmaatschap beëindigen van Fatima Synthetisch (${FATIMA}) als consulent in Team Noord`,
    });
    fireEvent.click(knop);

    const vraag = await screen.findByRole('region', { name: 'Lidmaatschap van Fatima Synthetisch beëindigen?' });
    expect(vraag.textContent).toContain(`Fatima Synthetisch (${FATIMA}) is dan geen consulent meer in Team Noord`);
    fireEvent.click(within(vraag).getByRole('button', { name: 'Annuleren' }));

    expect(screen.queryByRole('region', { name: 'Lidmaatschap van Fatima Synthetisch beëindigen?' })).toBeNull();
    expect(lichaamVan('POST', '/api/beheer/teams/noord/leden/beeindigen')).toBeUndefined();
    await waitFor(() => expect(document.activeElement).toBe(knop));
  });

  it.each([
    ['al lid', 'Rol in het team', 'Deze medewerker heeft die rol al in dit team.'],
    ['rol past niet bij het team', 'Rol in het team', /hoort bij een ander domein/],
  ])('een lid toevoegen geweigerd (%s): de fout bij het veld in dat team (AUD-075)', async (reden, veld, tekst) => {
    bff.routes['POST /api/beheer/teams/noord/leden'] = ongeldig(reden);
    open('noord');
    const f = await formulier('Lid toevoegen aan Team Noord');
    fireEvent.click(within(f).getByRole('button', { name: 'Lid toevoegen' }));

    expect((await within(f).findByRole('alert')).textContent).toMatch(tekst);
    const element = within(f).getByRole('combobox', { name: veld });
    await waitFor(() => expect(document.activeElement).toBe(element));
    expect(element.getAttribute('aria-invalid')).toBe('true');
  });

  it('een lid toevoegen zonder keuze (400): de fout bij de keuze die ontbreekt (AUD-075)', async () => {
    bff.routes['POST /api/beheer/teams/noord/leden'] = () => ({ status: 400, lichaam: { message: 'x' } });
    open('noord');
    const f = await formulier('Lid toevoegen aan Team Noord');
    const medewerker = within(f).getByRole('combobox', { name: 'Medewerker' });
    fireEvent.click(within(f).getByRole('button', { name: 'Lid toevoegen' }));
    await waitFor(() => expect(document.activeElement).toBe(medewerker));

    kies(medewerker, DAAN);
    fireEvent.click(within(f).getByRole('button', { name: 'Lid toevoegen' }));
    await waitFor(() =>
      expect(document.activeElement).toBe(within(f).getByRole('combobox', { name: 'Rol in het team' })),
    );
  });

  it.each([
    ['nog werk in dit team', /nog meldingen of aanvragen die niet zijn afgerond/],
    ['laatste teamleider', /laatste teamleider van het team/],
  ])('beëindigen geweigerd (%s): de reden in woorden', async (reden, tekst) => {
    bff.routes['POST /api/beheer/teams/noord/leden/beeindigen'] = ongeldig(reden);
    open('noord');
    await beeindig('Fatima Synthetisch', FATIMA);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(tekst);
    expect(screen.getByRole('region', { name: 'Leden' }).contains(alert)).toBe(true);
    await waitFor(() => expect(document.activeElement?.contains(alert)).toBe(true));
  });

  it('even bezet (503): niets veranderd, met wanneer opnieuw', async () => {
    bff.routes['PUT /api/beheer/teams/noord/naam'] = () => ({ status: 503, headers: { 'Retry-After': '2' } });
    open('noord');
    const f = await formulier('Naam van Team Noord wijzigen');
    typ(within(f).getByRole('textbox', { name: 'Nieuwe naam van het team' }), 'X');
    fireEvent.click(within(f).getByRole('button', { name: 'Naam wijzigen' }));

    const alert = await within(f).findByRole('alert');
    expect(alert.textContent).toMatch(/even bezet.*over 2 seconden opnieuw/);
    // Dit ligt niet aan een veld: de focus gaat naar de melding zelf.
    await waitFor(() => expect(document.activeElement?.contains(alert)).toBe(true));
    expect(within(f).getByRole('textbox').getAttribute('aria-invalid')).toBeNull();
  });
});
