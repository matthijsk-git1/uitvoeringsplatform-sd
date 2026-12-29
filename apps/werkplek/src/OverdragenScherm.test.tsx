import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import type { MijnTeams } from './bff/mijn-teams';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { consulent, teamleider } from './voorbeelden/ik';
import { mijnTeams } from './voorbeelden/mijn-teams';
import { drieOvergedragen, eenOvergedragen, nietsOvergedragen } from './voorbeelden/overdragen';

// Werk overdragen op `/team/overdragen` (T3; R-010, R-022; ADR-0027; plan-werkplek-herverdelen-en-overdragen.md). Kies
// het team (alleen bij meer dan één), van wie en naar wie (beide uit de consulenten van dat team, op naam, uit
// `GET /api/mijn-teams`), de reden en de toelichting. Bevestigen is één aanroep; daarna het aantal overgedragen
// meldingen en hun nummers. Het scherm toetst de invoer niet zelf (beslispunt D): de API zegt met 422 wat er
// ontbreekt, en het scherm zet dat bij het veld, met de focus erop. Nooit een intern ID van een medewerker in beeld.
// De focus volgt in een effect ná de render die de uitkomst toont; daarom wacht elke toets op de focus met waitFor.

const bff = gebruikNepBff();

const POST_NOORD = 'POST /api/teams/noord/overdragen';

const formulier = () => screen.findByRole('form', { name: 'Werk overdragen' });
const keuzelijst = (f: HTMLElement, naam: string) => within(f).getByRole('combobox', { name: naam });
const opties = (lijst: HTMLElement) =>
  within(lijst)
    .getAllByRole('option')
    .map((o) => o.textContent);
const waarden = (lijst: HTMLElement) =>
  within(lijst)
    .getAllByRole('option')
    .map((o) => (o as HTMLOptionElement).value);
const kies = (veld: HTMLElement, waarde: string) => fireEvent.change(veld, { target: { value: waarde } });
const bevestig = (f: HTMLElement) => fireEvent.click(within(f).getByRole('button', { name: 'Overdragen' }));

/** De verzoeken naar overdragen in Team Noord, met hun lichaam. */
function legVast(route: Route): { lichamen: unknown[] } {
  const vast = { lichamen: [] as unknown[] };
  bff.routes[POST_NOORD] = (init) => {
    vast.lichamen.push(JSON.parse(String(init?.body)));
    return route(init);
  };
  return vast;
}

const ongeldig =
  (fout: string): Route =>
  () => ({
    status: 422,
    lichaam: { message: `Ongeldige invoer: ${fout}`, error: 'Unprocessable Entity', statusCode: 422, reden: fout },
  });

/** Opent het scherm en kiest Team Noord. */
async function openNoord(): Promise<HTMLElement> {
  render(<App />);
  const f = await formulier();
  kies(keuzelijst(f, 'Team'), 'noord');
  return f;
}

/** Opent het scherm, kiest Team Noord en vult alles in: van Fatima naar Daan, afwezig. */
async function vulIn(): Promise<HTMLElement> {
  const f = await openNoord();
  kies(keuzelijst(f, 'Van consulent'), 'C-15');
  kies(keuzelijst(f, 'Naar consulent'), 'C-20');
  kies(keuzelijst(f, 'Reden'), 'afwezig');
  return f;
}

/** De vaste plek waar de uitkomst staat en waar de focus heen gaat na een uitkomst die niet bij een veld hoort. */
const uitkomst = () => document.getElementById('overdragen-uitkomst');

const alleenTeamNoord: MijnTeams = { teams: mijnTeams.teams.filter((t) => t.id === 'noord') };

beforeEach(() => {
  bff.ingelogd(teamleider);
  bff.routes['GET /api/mijn-teams'] = ok(mijnTeams);
  window.history.replaceState({}, '', '/team/overdragen');
});

describe('het scherm', () => {
  it('in de kop als huidig scherm, met de doelbalk werk verdelen', async () => {
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Werk overdragen' })).toBeDefined();
    const link = within(screen.getByRole('navigation', { name: 'Werkplek' })).getByRole('link', {
      name: 'Werk overdragen',
    });
    expect(link.getAttribute('href')).toBe('/team/overdragen');
    expect(link.getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Doel: werk verdelen.')).toBeDefined();
  });

  it('een consulent zonder de rol teamleider: geen scherm, en de API wordt niets gevraagd', async () => {
    bff.ingelogd(consulent);
    render(<App />);

    expect(await screen.findByText('Dit scherm is er niet voor jouw rol.')).toBeDefined();
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/'))).toHaveLength(0);
  });

  it('meer dan één team: eerst het team kiezen; van en naar pas daarna, met de consulenten van dat team', async () => {
    render(<App />);
    const f = await formulier();

    expect(opties(keuzelijst(f, 'Team'))).toEqual(['Kies een team', 'Team Noord', 'Team Zuid']);
    expect(opties(keuzelijst(f, 'Van consulent'))).toEqual(['Kies eerst een team']);
    expect(opties(keuzelijst(f, 'Naar consulent'))).toEqual(['Kies eerst een team']);

    kies(keuzelijst(f, 'Team'), 'noord');
    for (const naam of ['Van consulent', 'Naar consulent']) {
      expect(opties(keuzelijst(f, naam))).toEqual([
        'Kies een consulent',
        'Fatima Synthetisch',
        'Daan Synthetisch',
        'Naam onbekend',
      ]);
      // De keuze gaat op het interne ID, maar dat staat nergens in beeld.
      expect(waarden(keuzelijst(f, naam))).toEqual(['', 'C-15', 'C-20', 'C-23']);
    }
    expect(within(f).getAllByText('De consulenten van Team Noord.')).toHaveLength(2);
    expect(screen.queryByText(/C-\d/)).toBeNull();
  });

  it('een ander team kiezen zet van en naar terug', async () => {
    const f = await openNoord();
    kies(keuzelijst(f, 'Van consulent'), 'C-15');
    kies(keuzelijst(f, 'Team'), 'zuid');

    expect((keuzelijst(f, 'Van consulent') as HTMLSelectElement).value).toBe('');
    expect(opties(keuzelijst(f, 'Van consulent'))).toEqual(['Kies een consulent', 'Ravi Synthetisch']);
  });

  it('één team: geen keuze voor het team, het staat erbij, en van en naar meteen', async () => {
    bff.routes['GET /api/mijn-teams'] = ok(alleenTeamNoord);
    render(<App />);
    const f = await formulier();

    expect(within(f).queryByRole('combobox', { name: 'Team' })).toBeNull();
    expect(within(f).getByText('Het werk gaat over binnen Team Noord.')).toBeDefined();
    expect(opties(keuzelijst(f, 'Van consulent'))).toContain('Fatima Synthetisch');
  });

  it('de reden uit de vaste lijst van de API, een toelichting, en wat er overgaat', async () => {
    render(<App />);
    const f = await formulier();

    expect(opties(keuzelijst(f, 'Reden'))).toEqual([
      'Kies een reden',
      'Afwezig',
      'Uit dienst',
      'Te hoge belasting',
      'Anders',
    ]);
    expect(within(f).getByRole('textbox', { name: 'Toelichting' }).getAttribute('aria-describedby')).toBeTruthy();
    expect(within(f).getByText(/^Nodig bij de reden Anders, hoogstens 500 tekens\./)).toBeDefined();
    expect(
      within(f).getByText(
        'Alles van deze consulent in dit team wat niet is afgerond, gaat over. Elke melding krijgt een taak voor de ' +
          'overdracht; de termijn van het onderzoek loopt door. Komt de consulent terug, dan gaat het werk niet ' +
          'vanzelf terug.',
      ),
    ).toBeDefined();
  });

  it('de knop Overdragen heeft de waarschuwing als beschrijving, met de gekozen namen (review #250, 3)', async () => {
    const f = await openNoord();
    const knop = within(f).getByRole('button', { name: 'Overdragen' });
    const beschrijving = () => document.getElementById(knop.getAttribute('aria-describedby') ?? '')?.textContent;

    expect(beschrijving()).toMatch(/^Alles van deze consulent in dit team wat niet is afgerond, gaat over\./);

    kies(keuzelijst(f, 'Van consulent'), 'C-15');
    expect(beschrijving()).toMatch(/^Alles van Fatima Synthetisch in Team Noord wat niet is afgerond, gaat over\. /);

    kies(keuzelijst(f, 'Naar consulent'), 'C-20');
    expect(beschrijving()).toBe(
      'Alles van Fatima Synthetisch in Team Noord wat niet is afgerond, gaat over naar Daan Synthetisch. Elke ' +
        'melding krijgt een taak voor de overdracht; de termijn van het onderzoek loopt door. Komt de consulent ' +
        'terug, dan gaat het werk niet vanzelf terug.',
    );
    expect(screen.queryByText(/C-\d/)).toBeNull();
  });

  it('twee teams met dezelfde naam: de keuzelijst zegt dat er twee zijn, zonder ID', async () => {
    bff.routes['GET /api/mijn-teams'] = ok({
      teams: [
        ...mijnTeams.teams,
        { id: 'noord-2', naam: 'Team Noord', verdeling: 'geen', consulenten: [], andereTeams: [] },
      ],
    });
    render(<App />);

    expect(opties(keuzelijst(await formulier(), 'Team'))).toEqual([
      'Kies een team',
      'Team Noord (1 van 2 met deze naam)',
      'Team Zuid',
      'Team Noord (2 van 2 met deze naam)',
    ]);
  });

  it('een team zonder consulenten: dat staat erbij, en overdragen kan nog steeds (de API beslist)', async () => {
    bff.routes['GET /api/mijn-teams'] = ok({
      teams: [{ id: 'noord', naam: 'Team Noord', verdeling: 'geen', consulenten: [], andereTeams: [] }],
    });
    render(<App />);
    const f = await formulier();

    expect(within(f).getAllByText('Team Noord heeft geen consulenten.')).toHaveLength(2);
    expect(within(f).getByRole('button', { name: 'Overdragen' })).toBeDefined();
  });

  it('geen team: dat staat er, zonder formulier', async () => {
    bff.routes['GET /api/mijn-teams'] = ok({ teams: [] });
    render(<App />);

    expect(
      await screen.findByText('Je bent van geen team teamleider. Er is geen werk om over te dragen.'),
    ).toBeDefined();
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('de teams zijn niet op te halen: een fout, zonder formulier', async () => {
    bff.routes['GET /api/mijn-teams'] = () => ({ status: 500 });
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toBe(
      'De consulenten van jouw teams konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.',
    );
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('de API weigert de teams (403): de vaste zin', async () => {
    bff.routes['GET /api/mijn-teams'] = () => ({ status: 403 });
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toBe('Alleen een teamleider kan werk overdragen.');
  });
});

describe('bevestigen', () => {
  it('één aanroep met van, naar, reden en toelichting en de CSRF-header; daarna het aantal en de nummers', async () => {
    const vast = legVast(ok(drieOvergedragen));
    const f = await vulIn();
    kies(keuzelijst(f, 'Reden'), 'anders');
    fireEvent.change(within(f).getByRole('textbox', { name: 'Toelichting' }), {
      target: { value: 'Synthetisch: lang verlof.' },
    });
    bevestig(f);

    const bevestiging = await screen.findByText(
      '3 meldingen van Fatima Synthetisch in Team Noord zijn overgedragen aan Daan Synthetisch: 2026-000002, 2026-000005 en 2026-000008.',
    );
    expect(bevestiging.closest('[role="status"]')).not.toBeNull();
    expect(vast.lichamen).toEqual([
      { van: 'C-15', naar: 'C-20', reden: 'anders', toelichting: 'Synthetisch: lang verlof.' },
    ]);
    const post = bff.verzoeken.filter((v) => v.methode === 'POST');
    expect(post).toHaveLength(1);
    expect(post[0]?.headers.get('X-Werkplek')).toBe('1');
    // De focus op de uitkomst; het formulier leeg voor een volgende overdracht, het team blijft.
    await waitFor(() => expect(document.activeElement).toBe(uitkomst()));
    expect((keuzelijst(f, 'Team') as HTMLSelectElement).value).toBe('noord');
    for (const naam of ['Van consulent', 'Naar consulent', 'Reden'])
      expect((keuzelijst(f, naam) as HTMLSelectElement).value).toBe('');
    expect((within(f).getByRole('textbox', { name: 'Toelichting' }) as HTMLTextAreaElement).value).toBe('');
    expect(screen.getByRole('link', { name: 'Naar de teamwerkvoorraad' }).getAttribute('href')).toBe('/team');
  });

  it('één melding', async () => {
    legVast(ok(eenOvergedragen));
    bevestig(await vulIn());

    expect(
      await screen.findByText(
        '1 melding van Fatima Synthetisch in Team Noord is overgedragen aan Daan Synthetisch: 2026-000002.',
      ),
    ).toBeDefined();
  });

  it('niets overgedragen: dat staat er', async () => {
    legVast(ok(nietsOvergedragen));
    bevestig(await vulIn());

    expect(
      await screen.findByText(
        'Er is niets overgedragen: Fatima Synthetisch heeft in Team Noord geen meldingen die niet zijn afgerond.',
      ),
    ).toBeDefined();
  });

  it('naar een consulent zonder naam: de bevestiging zegt dat, zonder ID', async () => {
    legVast(ok({ ...eenOvergedragen, consulent: 'C-23' }));
    const f = await vulIn();
    kies(keuzelijst(f, 'Naar consulent'), 'C-23');
    bevestig(f);

    expect(
      await screen.findByText(
        '1 melding van Fatima Synthetisch in Team Noord is overgedragen aan een consulent zonder bekende naam: 2026-000002.',
      ),
    ).toBeDefined();
    expect(screen.queryByText(/C-\d/)).toBeNull();
  });

  it('met één team: naar dat team, zonder te kiezen', async () => {
    bff.routes['GET /api/mijn-teams'] = ok(alleenTeamNoord);
    const vast = legVast(ok(drieOvergedragen));
    render(<App />);
    const f = await formulier();
    kies(keuzelijst(f, 'Van consulent'), 'C-15');
    bevestig(f);

    await screen.findByRole('status');
    expect(vast.lichamen).toEqual([{ van: 'C-15' }]);
  });

  it('bevestigen staat uit zolang de aanroep loopt, en een tweede klik doet niets', async () => {
    legVast(ok(drieOvergedragen));
    const f = await vulIn();
    const knop = within(f).getByRole('button', { name: 'Overdragen' });
    let klaar: (() => void) | undefined;
    const echteFetch = globalThis.fetch;
    globalThis.fetch = (async (...args: Parameters<typeof fetch>) => {
      await new Promise<void>((r) => {
        klaar = r;
      });
      return echteFetch(...args);
    }) as typeof fetch;
    fireEvent.click(knop);

    // NL Design System schakelt de knop uit met aria-disabled; het scherm negeert de klik zelf.
    expect(knop.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(knop);
    globalThis.fetch = echteFetch;
    klaar?.();
    expect(await screen.findByText(/^3 meldingen van/)).toBeDefined();
    expect(bff.verzoeken.filter((v) => v.methode === 'POST')).toHaveLength(1);
  });
});

describe('het scherm toetst de invoer niet zelf (beslispunt D): de API zegt wat ontbreekt, bij het veld', () => {
  it('niets ingevuld: de aanroep gaat toch, met een leeg lichaam; de fout van de API bij de reden', async () => {
    const vast = legVast(ongeldig('reden ontbreekt'));
    const f = await openNoord();
    bevestig(f);

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Er is niets overgedragen. Kijk bij het veld wat er mist.',
    );
    expect(vast.lichamen).toEqual([{}]);
    const reden = keuzelijst(f, 'Reden');
    expect(reden.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(reden.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Kies een reden.');
    await waitFor(() => expect(document.activeElement).toBe(reden));
  });

  it.each([
    ['reden ontbreekt', 'Reden', 'Kies een reden.'],
    ['onbekende reden', 'Reden', 'Kies een reden uit de lijst.'],
    ['toelichting ontbreekt', 'Toelichting', 'Bij de reden Anders is een toelichting nodig.'],
    ['toelichting te lang', 'Toelichting', 'De toelichting is te lang: hoogstens 500 tekens.'],
    ['vorige consulent ontbreekt', 'Van consulent', 'Kies van wie het werk overgaat.'],
    ['consulent ontbreekt', 'Naar consulent', 'Kies naar wie het werk gaat.'],
    [
      'nieuwe consulent is dezelfde als de vorige',
      'Naar consulent',
      'Het werk kan niet naar dezelfde consulent. Kies een andere.',
    ],
  ])('%s: bij het veld %s, met de focus erop', async (fout, veld, tekst) => {
    legVast(ongeldig(fout));
    const f = await vulIn();
    bevestig(f);

    await screen.findByRole('alert');
    const invoer = veld === 'Toelichting' ? within(f).getByRole('textbox', { name: veld }) : keuzelijst(f, veld);
    expect(invoer.getAttribute('aria-invalid')).toBe('true');
    expect(within(f).getByText(tekst)).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(invoer));
    // Alleen dat ene veld, en wat er gekozen was, blijft staan.
    expect(f.querySelectorAll('[aria-invalid]')).toHaveLength(1);
    expect((keuzelijst(f, 'Van consulent') as HTMLSelectElement).value).toBe('C-15');
  });

  it('een fout die het scherm niet kent: wat de API zegt, en de focus op de vaste plek', async () => {
    legVast(ongeldig('iets nieuws'));
    bevestig(await vulIn());

    expect((await screen.findByRole('alert')).textContent).toBe('Er is niets overgedragen: iets nieuws.');
    await waitFor(() => expect(document.activeElement).toBe(uitkomst()));
  });

  it('na een fout en een nieuwe poging: de oude fout is weg', async () => {
    let keer = 0;
    legVast((init) => (++keer === 1 ? ongeldig('reden ontbreekt')(init) : ok(drieOvergedragen)(init)));
    const f = await vulIn();
    kies(keuzelijst(f, 'Reden'), '');
    bevestig(f);
    await within(f).findByText('Kies een reden.');
    kies(keuzelijst(f, 'Reden'), 'afwezig');
    bevestig(f);

    expect(await screen.findByText(/^3 meldingen van/)).toBeDefined();
    expect(screen.queryByText('Kies een reden.')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('zonder team (bij meer teams): er is niets om de API te vragen; de fout bij het team, met de focus erop', async () => {
    render(<App />);
    const f = await formulier();
    bevestig(f);

    const team = keuzelijst(f, 'Team');
    expect(await within(f).findByText('Kies een team.')).toBeDefined();
    expect(team.getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(team));
    expect(bff.verzoeken.filter((v) => v.methode === 'POST')).toHaveLength(0);
  });
});

describe('andere antwoorden: in de uitkomst, met de focus op de vaste plek', () => {
  it.each<[string, Route, string]>([
    ['403', () => ({ status: 403 }), 'Alleen een teamleider kan werk overdragen.'],
    [
      '404',
      () => ({ status: 404 }),
      'Overdragen is geweigerd: je bent geen teamleider (meer) van dit team, of de consulent naar wie het werk zou ' +
        'gaan, is geen consulent (meer) in dit team. Er is niets overgedragen. Vernieuw de pagina om de teams en ' +
        'consulenten opnieuw op te halen.',
    ],
    [
      '503',
      () => ({ status: 503, headers: { 'Retry-After': '2' } }),
      'Het team is even bezet. Er is niets overgedragen; probeer het over 2 seconden opnieuw.',
    ],
    [
      '503 zonder Retry-After',
      () => ({ status: 503 }),
      'Het team is even bezet. Er is niets overgedragen; probeer het zo opnieuw.',
    ],
    [
      '400 op het lichaam',
      () => ({ status: 400, lichaam: { message: 'Ongeldig verzoek' } }),
      'Er is niets overgedragen: het verzoek had niet de goede vorm. Een toelichting is hoogstens 500 tekens.',
    ],
    [
      '400 op het team-ID',
      () => ({ status: 400, lichaam: { message: 'Ongeldig melding-ID' } }),
      'Er is niets overgedragen: de API kan dit team niet in het adres lezen, dus kan het werk van dit team niet in ' +
        'één keer over. Herverdeel de meldingen een voor een op de teamwerkvoorraad.',
    ],
    [
      '400 zonder bekende zin',
      () => ({ status: 400 }),
      'Er is niets overgedragen: het verzoek had niet de goede vorm.',
    ],
    [
      '401',
      () => ({ status: 401 }),
      'Je sessie is verlopen; er is niets overgedragen. Laat deze pagina open, log opnieuw in in een nieuw tabblad en ' +
        'klik daarna hier opnieuw op Overdragen.',
    ],
    ['500', () => ({ status: 500 }), 'Overdragen is niet gelukt. Probeer het opnieuw.'],
  ])('%s', async (_, route, tekst) => {
    legVast(route);
    const f = await vulIn();
    bevestig(f);

    expect((await screen.findByRole('alert')).textContent).toBe(tekst);
    await waitFor(() => expect(document.activeElement).toBe(uitkomst()));
    // Wat er gekozen was, blijft staan.
    expect((keuzelijst(f, 'Naar consulent') as HTMLSelectElement).value).toBe('C-20');
  });

  it.each<[string, Route]>([
    ['502', () => ({ status: 502 })],
    ['504', () => ({ status: 504 })],
    ['een antwoord dat niet past', ok({ ...drieOvergedragen, van: 'C-15' })],
  ])('niet zeker (%s): kijk eerst in de teamwerkvoorraad', async (_, route) => {
    legVast(route);
    bevestig(await vulIn());

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(
      'Het is niet zeker of het werk is overgedragen: er kwam geen duidelijk antwoord. Kijk in de teamwerkvoorraad ' +
        'bij wie de meldingen nu liggen, voordat je het opnieuw probeert.',
    );
    expect(within(alert).getByRole('link', { name: 'teamwerkvoorraad' }).getAttribute('href')).toBe('/team');
    await waitFor(() => expect(document.activeElement).toBe(uitkomst()));
  });

  it('geen antwoord: niet zeker', async () => {
    legVast(ok(drieOvergedragen));
    const f = await vulIn();
    const echteFetch = globalThis.fetch;
    globalThis.fetch = (async (pad: string, init?: RequestInit) =>
      pad.endsWith('/overdragen')
        ? Promise.reject(new TypeError('Failed to fetch'))
        : echteFetch(pad, init)) as typeof fetch;
    bevestig(f);

    expect((await screen.findByRole('alert')).textContent).toMatch(/^Het is niet zeker of het werk is overgedragen/);
    globalThis.fetch = echteFetch;
  });
});

describe('onopgeslagen invoer (AUD-021)', () => {
  it('waarschuwt bij vertrek zolang er een toelichting staat; na een fout nog steeds, na het overdragen niet meer', async () => {
    const vraagt = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    const f = await vulIn();
    expect(vraagt()).toBe(false);
    kies(within(f).getByRole('textbox', { name: 'Toelichting' }), 'Synthetisch: verlof tot het voorjaar.');
    expect(vraagt()).toBe(true);

    bff.routes[POST_NOORD] = () => ({ status: 500 });
    bevestig(f);
    await screen.findByRole('alert');
    expect(vraagt()).toBe(true);

    bff.routes[POST_NOORD] = ok(eenOvergedragen);
    bevestig(f);
    await screen.findByRole('link', { name: 'Naar de teamwerkvoorraad' });
    await waitFor(() => expect(vraagt()).toBe(false));
  });
});
