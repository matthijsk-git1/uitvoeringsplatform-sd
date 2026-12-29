import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { naarDaan, toegewezenAanFatima } from './voorbeelden/herverdelen';
import { teamleider } from './voorbeelden/ik';
import { eenTeam, mijnTeams } from './voorbeelden/mijn-teams';
import { teamwerkvoorraad } from './voorbeelden/teamwerkvoorraad';

// Toewijzen en herverdelen op de teamwerkvoorraad (T2; R-010, R-022; plan-werkplek-herverdelen-en-overdragen.md).
// Per regel een handeling die onder de regel een formulier opent: de consulent uit de consulenten van het team van
// die melding, op naam (`GET /api/mijn-teams`), de reden en de toelichting. Bevestigen is één aanroep. Het scherm
// toetst de invoer niet zelf (beslispunt D): de API zegt met 422 wat er ontbreekt, en het scherm toont dat bij het
// veld. Daarna laadt de lijst opnieuw en zegt het scherm naar wie de melding ging.

const bff = gebruikNepBff();

const POST_M2 = 'POST /api/meldingen/M-2/herverdelen';

const tabel = () => screen.findByRole('table', { name: /^Teamwerkvoorraad/ });
const knop = (naam: string) => screen.findByRole('button', { name: naam });
const formulier = (naam: string) => screen.findByRole('form', { name: naam });
const opties = (keuzelijst: HTMLElement) =>
  within(keuzelijst)
    .getAllByRole('option')
    .map((o) => o.textContent);

/** Opent het formulier van melding M-2 (Team Noord, nu bij Fatima). */
async function openM2() {
  render(<App />);
  fireEvent.click(await knop('Herverdelen melding 2026-000002'));
  return within(await formulier('Melding 2026-000002 herverdelen'));
}

const kies = (veld: HTMLElement, waarde: string) => fireEvent.change(veld, { target: { value: waarde } });

/** De verzoeken naar herverdelen, met hun lichaam. */
function legVast(route: Route): { lichamen: unknown[] } {
  const vast = { lichamen: [] as unknown[] };
  bff.routes[POST_M2] = (init) => {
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

/** De lijst zonder M-2: een collega-teamleider heeft hem intussen weggezet. */
const zonderM2 = { ...teamwerkvoorraad, meldingen: teamwerkvoorraad.meldingen.filter((m) => m.id !== 'M-2') };

/** De focus staat op het blok met de foutmelding (met tabindex -1), niet op de pagina zelf. */
const focusOpFoutmelding = (fout: HTMLElement) =>
  document.activeElement !== document.body &&
  document.activeElement?.getAttribute('tabindex') === '-1' &&
  document.activeElement.contains(fout);

const aantalKeerOpgehaald = () => bff.verzoeken.filter((v) => v.pad.startsWith('/api/teamwerkvoorraad')).length;

beforeEach(() => {
  bff.ingelogd(teamleider);
  bff.routes['GET /api/teamwerkvoorraad'] = ok(teamwerkvoorraad);
  bff.routes['GET /api/mijn-teams'] = ok(mijnTeams);
  window.history.replaceState({}, '', '/team');
});

describe('het formulier onder de regel', () => {
  it('herverdelen opent onder de regel een formulier, met de consulenten van het team van die melding op naam', async () => {
    const f = await openM2();

    const consulent = f.getByRole('combobox', { name: 'Consulent' });
    expect(opties(consulent)).toEqual([
      'Kies een consulent',
      'Fatima Synthetisch (heeft deze melding nu)',
      'Daan Synthetisch',
      'Naam onbekend',
    ]);
    // De keuze gaat op het interne ID, maar dat staat nergens in beeld.
    expect(
      within(consulent)
        .getAllByRole('option')
        .map((o) => (o as HTMLOptionElement).value),
    ).toEqual(['', 'C-15', 'C-20', 'C-23']);
    expect(screen.queryByText(/C-15|C-20|C-23/)).toBeNull();
    expect(f.getByText('De consulenten van Team Noord.')).toBeDefined();
    expect(f.getByText('Nu bij Fatima Synthetisch.')).toBeDefined();

    // Direct onder de regel van M-2, in de tabel.
    const rijen = within(await tabel()).getAllByRole('row');
    expect(within(rijen[1] as HTMLElement).getAllByRole('cell')[0]?.textContent).toBe('2026-000002Team Noord');
    expect(
      within(rijen[2] as HTMLElement).getByRole('form', { name: 'Melding 2026-000002 herverdelen' }),
    ).toBeDefined();
    const open = await knop('Herverdelen melding 2026-000002');
    expect(open.getAttribute('aria-expanded')).toBe('true');
    // De knop wijst naar het formulier dat hij opent (review PR #248, punt 5).
    expect(document.getElementById(open.getAttribute('aria-controls') ?? '')).toBe(
      await formulier('Melding 2026-000002 herverdelen'),
    );
  });

  it('de reden uit de vaste lijst van de API, en een toelichting', async () => {
    const f = await openM2();

    expect(opties(f.getByRole('combobox', { name: 'Reden' }))).toEqual([
      'Kies een reden',
      'Afwezig',
      'Uit dienst',
      'Te hoge belasting',
      'Anders',
    ]);
    const toelichting = f.getByRole('textbox', { name: 'Toelichting' });
    expect(toelichting.getAttribute('aria-describedby')).toBeTruthy();
    expect(f.getByText(/^Nodig bij de reden Anders, hoogstens 500 tekens\./)).toBeDefined();
    expect(
      f.getByText('De consulent krijgt een taak voor de overdracht. De termijn van het onderzoek loopt door.'),
    ).toBeDefined();
  });

  it('een melding zonder consulent: toewijzen, met de consulenten van dat team', async () => {
    render(<App />);
    fireEvent.click(await knop('Toewijzen melding 2026-000004'));
    const f = within(await formulier('Melding 2026-000004 toewijzen'));

    expect(opties(f.getByRole('combobox', { name: 'Consulent' }))).toEqual(['Kies een consulent', 'Ravi Synthetisch']);
    expect(f.getByText('De consulenten van Team Zuid.')).toBeDefined();
    expect(f.queryByText(/^Nu bij/)).toBeNull();
    // Er is niemand van wie de melding weggaat (R-010, AUD-067).
    expect(f.queryByRole('combobox', { name: 'Reden' })).toBeNull();
    expect(f.queryByRole('textbox', { name: 'Toelichting' })).toBeNull();
  });

  it('twee consulenten met dezelfde naam: de keuzelijst zegt dat er twee zijn, zonder ID', async () => {
    const dubbel = structuredClone(mijnTeams);
    dubbel.teams[0]?.consulenten.push({ id: 'C-24', naam: 'Daan Synthetisch' }, { id: 'C-25', naam: null });
    bff.routes['GET /api/mijn-teams'] = ok(dubbel);
    const f = await openM2();

    expect(opties(f.getByRole('combobox', { name: 'Consulent' }))).toEqual([
      'Kies een consulent',
      'Fatima Synthetisch (heeft deze melding nu)',
      'Daan Synthetisch (1 van 2 met deze naam)',
      'Naam onbekend (1 van 2 zonder naam)',
      'Daan Synthetisch (2 van 2 met deze naam)',
      'Naam onbekend (2 van 2 zonder naam)',
    ]);
  });

  it('een team zonder consulenten: dat staat erbij, en bevestigen kan nog steeds (de API beslist)', async () => {
    const leeg = structuredClone(mijnTeams);
    if (leeg.teams[1]) leeg.teams[1].consulenten = [];
    bff.routes['GET /api/mijn-teams'] = ok(leeg);
    render(<App />);
    fireEvent.click(await knop('Toewijzen melding 2026-000004'));
    const f = within(await formulier('Melding 2026-000004 toewijzen'));

    expect(opties(f.getByRole('combobox', { name: 'Consulent' }))).toEqual(['Kies een consulent']);
    expect(f.getByText('Team Zuid heeft geen consulenten.')).toBeDefined();
    expect(f.getByRole('button', { name: 'Bevestigen' })).toBeDefined();
  });

  it('één formulier tegelijk', async () => {
    render(<App />);
    fireEvent.click(await knop('Herverdelen melding 2026-000002'));
    fireEvent.click(await knop('Toewijzen melding 2026-000003'));

    expect(await formulier('Melding 2026-000003 toewijzen')).toBeDefined();
    expect(screen.queryByRole('form', { name: 'Melding 2026-000002 herverdelen' })).toBeNull();
    expect((await knop('Herverdelen melding 2026-000002')).getAttribute('aria-expanded')).toBe('false');
  });

  // R-082: de teamleider ziet waarom de melding bij dit team ligt, en niet welke wijk het is.
  it.each([
    ['Herverdelen melding 2026-000002', /^Deze melding kwam bij dit team door de wijk waar de inwoner woont\.$/],
    ['Toewijzen melding 2026-000004', /^De wijk waar de inwoner woont, is niet gevonden\. Daarom kwam deze melding/],
  ])('%s: waarom de melding bij dit team ligt', async (naam, tekst) => {
    render(<App />);
    fireEvent.click(await knop(naam));
    expect(within(await screen.findByRole('form', { name: /^Melding/ })).getByText(tekst)).toBeDefined();
  });

  it('speelde de wijk geen rol, dan staat er niets over', async () => {
    render(<App />);
    fireEvent.click(await knop('Toewijzen melding 2026-000003'));
    const f = await screen.findByRole('form', { name: /^Melding/ });
    expect(within(f).queryByText(/wijk/)).toBeNull();
  });

  it('met een toelichting: een waarschuwing bij vertrek, en een andere regel wist haar niet (AUD-021)', async () => {
    const vraagt = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    const f = await openM2();
    const toelichting = f.getByRole('textbox', { name: 'Toelichting' }) as HTMLTextAreaElement;
    expect(vraagt()).toBe(false);
    kies(toelichting, 'Synthetisch: op verzoek van het team.');
    expect(vraagt()).toBe(true);

    for (const naam of ['Toewijzen melding 2026-000004', 'Herverdelen melding 2026-000002']) {
      expect((await knop(naam)).getAttribute('aria-disabled')).toBe('true');
      fireEvent.click(await knop(naam));
    }
    expect(screen.queryByRole('form', { name: 'Melding 2026-000004 toewijzen' })).toBeNull();
    expect(toelichting.isConnected).toBe(true);
    expect(toelichting.value).toBe('Synthetisch: op verzoek van het team.');

    fireEvent.click(f.getByRole('button', { name: 'Annuleren' }));
    expect(vraagt()).toBe(false);
    fireEvent.click(await knop('Toewijzen melding 2026-000004'));
    expect(await formulier('Melding 2026-000004 toewijzen')).toBeDefined();
  });

  it('annuleren sluit het formulier zonder aanroep, en de focus gaat terug naar de knop', async () => {
    const f = await openM2();
    fireEvent.click(f.getByRole('button', { name: 'Annuleren' }));

    expect(screen.queryByRole('form')).toBeNull();
    expect(bff.verzoeken.filter((v) => v.methode === 'POST')).toHaveLength(0);
    await waitFor(async () => expect(document.activeElement).toBe(await knop('Herverdelen melding 2026-000002')));
  });

  it('openen zet de focus op de kop van het formulier', async () => {
    await openM2();

    await waitFor(() => expect(document.activeElement?.textContent).toBe('Melding 2026-000002 herverdelen'));
  });
});

describe('bevestigen', () => {
  it('één aanroep met naar, reden en toelichting en de CSRF-header; daarna de lijst opnieuw, en naar wie', async () => {
    const vast = legVast(ok(naarDaan));
    const f = await openM2();
    kies(f.getByRole('combobox', { name: 'Consulent' }), 'C-20');
    kies(f.getByRole('combobox', { name: 'Reden' }), 'anders');
    fireEvent.change(f.getByRole('textbox', { name: 'Toelichting' }), {
      target: { value: 'Synthetisch: andere verdeling van de wijk.' },
    });
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    expect(
      (await screen.findByText('Melding 2026-000002 is toegewezen aan Daan Synthetisch.')).closest('[role="status"]'),
    ).not.toBeNull();
    expect(vast.lichamen).toEqual([
      // `van`: bij wie M-2 lag in de lijst die het scherm toonde (besluit 11).
      { van: 'C-15', naar: 'C-20', reden: 'anders', toelichting: 'Synthetisch: andere verdeling van de wijk.' },
    ]);
    const post = bff.verzoeken.filter((v) => v.methode === 'POST');
    expect(post).toHaveLength(1);
    expect(post[0]?.headers.get('X-Werkplek')).toBe('1');
    expect(aantalKeerOpgehaald()).toBe(2);
    expect(screen.queryByRole('form')).toBeNull();
    await waitFor(async () => expect(document.activeElement).toBe(await knop('Herverdelen melding 2026-000002')));
  });

  it('toewijzen van een melding zonder consulent: dezelfde aanroep zonder reden, en de bevestiging noemt de naam', async () => {
    let lichaam: unknown;
    bff.routes['POST /api/meldingen/M-3/herverdelen'] = (init) => {
      lichaam = JSON.parse(String(init?.body));
      return { status: 200, lichaam: toegewezenAanFatima };
    };
    render(<App />);
    fireEvent.click(await knop('Toewijzen melding 2026-000003'));
    const f = within(await formulier('Melding 2026-000003 toewijzen'));
    kies(f.getByRole('combobox', { name: 'Consulent' }), 'C-15');
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    expect(await screen.findByText('Melding 2026-000003 is toegewezen aan Fatima Synthetisch.')).toBeDefined();
    expect(lichaam).toEqual({ van: null, naar: 'C-15' });
  });

  it('naar een consulent zonder naam: de bevestiging zegt dat, zonder ID', async () => {
    legVast(ok({ melding: 'M-2', consulent: 'C-23' }));
    const f = await openM2();
    kies(f.getByRole('combobox', { name: 'Consulent' }), 'C-23');
    kies(f.getByRole('combobox', { name: 'Reden' }), 'afwezig');
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    expect(
      await screen.findByText('Melding 2026-000002 is toegewezen aan een consulent zonder bekende naam.'),
    ).toBeDefined();
  });
});

describe('het scherm toetst de invoer niet zelf (beslispunt D): de API zegt wat ontbreekt, bij het veld', () => {
  it('zonder reden gaat de aanroep toch, zonder het veld; de fout van de API staat bij de reden', async () => {
    const vast = legVast(ongeldig('reden ontbreekt'));
    const f = await openM2();
    kies(f.getByRole('combobox', { name: 'Consulent' }), 'C-20');
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    expect((await f.findByRole('alert')).textContent).toBe(
      'Herverdelen is niet gelukt. Kijk bij het veld wat er mist.',
    );
    expect(vast.lichamen).toEqual([{ van: 'C-15', naar: 'C-20' }]);
    const reden = f.getByRole('combobox', { name: 'Reden' });
    expect(reden.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(reden.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Kies een reden.');
    await waitFor(() => expect(document.activeElement).toBe(reden));
    // Het formulier blijft open, met wat er al gekozen was; de lijst wordt niet opnieuw opgehaald.
    expect((f.getByRole('combobox', { name: 'Consulent' }) as HTMLSelectElement).value).toBe('C-20');
    expect(aantalKeerOpgehaald()).toBe(1);
  });

  it('niets ingevuld: de aanroep gaat toch, alleen met van', async () => {
    const vast = legVast(ongeldig('reden ontbreekt'));
    const f = await openM2();
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    await f.findByRole('alert');
    expect(vast.lichamen).toEqual([{ van: 'C-15' }]);
  });

  it.each([
    ['reden ontbreekt', 'Reden', 'Kies een reden.'],
    ['onbekende reden', 'Reden', 'Kies een reden uit de lijst.'],
    ['toelichting ontbreekt', 'Toelichting', 'Bij de reden Anders is een toelichting nodig.'],
    ['toelichting te lang', 'Toelichting', 'De toelichting is te lang: hoogstens 500 tekens.'],
    ['consulent ontbreekt', 'Consulent', 'Kies een consulent.'],
    [
      'nieuwe consulent is dezelfde als de huidige',
      'Consulent',
      'Deze consulent heeft de melding al. Kies een andere.',
    ],
  ])('%s: bij het veld %s', async (fout, veld, tekst) => {
    legVast(ongeldig(fout));
    const f = await openM2();
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    await f.findByRole('alert');
    const invoer = f.getByRole(veld === 'Toelichting' ? 'textbox' : 'combobox', { name: veld });
    expect(invoer.getAttribute('aria-invalid')).toBe('true');
    expect(f.getByText(tekst)).toBeDefined();
    // Alleen dat ene veld.
    expect(
      f
        .getAllByRole('combobox')
        .concat(f.getAllByRole('textbox'))
        .filter((v) => v.hasAttribute('aria-invalid')),
    ).toHaveLength(1);
  });

  it('een fout die het scherm niet kent: wat de API zegt, in het formulier', async () => {
    legVast(ongeldig('iets nieuws'));
    const f = await openM2();
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    expect((await f.findByRole('alert')).textContent).toBe('Herverdelen is niet gelukt: iets nieuws.');
  });

  it('na een fout en een nieuwe poging: de oude fout is weg', async () => {
    let keer = 0;
    legVast((init) => (++keer === 1 ? ongeldig('reden ontbreekt')(init) : ok(naarDaan)(init)));
    const f = await openM2();
    kies(f.getByRole('combobox', { name: 'Consulent' }), 'C-20');
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));
    await f.findByText('Kies een reden.');
    kies(f.getByRole('combobox', { name: 'Reden' }), 'afwezig');
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    expect(await screen.findByText('Melding 2026-000002 is toegewezen aan Daan Synthetisch.')).toBeDefined();
    expect(screen.queryByText('Kies een reden.')).toBeNull();
  });
});

describe('naar een ander team (R-010, AUD-017)', () => {
  const NAAR_TEAM = 'POST /api/meldingen/M-2/ander-team';

  /** Opent het formulier van M-2 en kiest een ander team in plaats van een consulent. */
  async function openAnderTeam() {
    const f = await openM2();
    fireEvent.click(f.getByRole('radio', { name: 'Naar een ander team' }));
    return f;
  }

  it('eerst staat het formulier op een consulent; bij een ander team zijn er andere namen en andere redenen', async () => {
    const f = await openM2();
    const keuze = within(f.getByRole('group', { name: 'Waar gaat de melding heen?' }));
    expect(keuze.getAllByRole('radio').map((r) => (r as HTMLInputElement).checked)).toEqual([true, false]);
    kies(f.getByRole('combobox', { name: 'Consulent' }), 'C-20');
    kies(f.getByRole('combobox', { name: 'Reden' }), 'afwezig');
    fireEvent.click(keuze.getByRole('radio', { name: 'Naar een ander team' }));

    expect(f.queryByRole('combobox', { name: 'Consulent' })).toBeNull();
    expect(opties(f.getByRole('combobox', { name: 'Team' }))).toEqual(['Kies een team', 'Team Oost', 'Team Zuid']);
    expect(opties(f.getByRole('combobox', { name: 'Reden' }))).toEqual([
      'Kies een reden',
      'Hoort bij een ander team',
      'Te hoge belasting',
      'Anders',
    ]);
    // Wat er bij de consulent gekozen was, gaat niet stil mee.
    expect((f.getByRole('combobox', { name: 'Team' }) as HTMLSelectElement).value).toBe('');
    expect((f.getByRole('combobox', { name: 'Reden' }) as HTMLSelectElement).value).toBe('');
    expect(
      f.getByText('Team Noord kan daarna niet meer bij de melding. De termijn van het onderzoek loopt door.'),
    ).toBeDefined();
  });

  it('een gemeente met één team: geen keuze, het formulier van altijd', async () => {
    bff.routes['GET /api/mijn-teams'] = ok(eenTeam);
    const f = await openM2();
    expect(f.queryByRole('radio')).toBeNull();
    expect(f.getByRole('combobox', { name: 'Consulent' })).toBeDefined();
  });

  it('één aanroep; daarna staat de melding niet meer in de lijst, en het scherm zegt bij welk team ze ligt', async () => {
    let lichaam: unknown;
    bff.routes[NAAR_TEAM] = (init) => {
      lichaam = JSON.parse(String(init?.body));
      bff.routes['GET /api/teamwerkvoorraad'] = ok(zonderM2);
      return { status: 200, lichaam: { melding: 'M-2', team: 'oost' } };
    };
    const f = await openAnderTeam();
    kies(f.getByRole('combobox', { name: 'Team' }), 'oost');
    kies(f.getByRole('combobox', { name: 'Reden' }), 'hoort bij een ander team');
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    const tekst = await screen.findByText(
      'Melding 2026-000002 ligt nu bij Team Oost. De teamleider van dat team wijst haar toe.',
    );
    expect(lichaam).toEqual({ van: 'C-15', naar: 'oost', reden: 'hoort bij een ander team' });
    expect(screen.queryByRole('button', { name: 'Herverdelen melding 2026-000002' })).toBeNull();
    await waitFor(() => expect(focusOpFoutmelding(tekst)).toBe(true));
  });

  it.each([
    ['team ontbreekt', 'Team', 'Kies een team.'],
    ['zaak ligt al bij dit team', 'Team', 'De melding ligt al bij dit team. Kies een ander team.'],
    [
      'team zonder teamleider',
      'Team',
      'Dit team heeft geen teamleider meer, dus niemand kan de melding daar toewijzen. Kies een ander team.',
    ],
    ['reden ontbreekt', 'Reden', 'Kies een reden.'],
  ])('422 %s: bij het veld %s', async (fout, veld, tekst) => {
    bff.routes[NAAR_TEAM] = ongeldig(fout);
    const f = await openAnderTeam();
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    expect((await f.findByRole('alert')).textContent).toBe('Overdragen is niet gelukt. Kijk bij het veld wat er mist.');
    expect(f.getByRole('combobox', { name: veld }).getAttribute('aria-invalid')).toBe('true');
    expect(f.getByText(tekst)).toBeDefined();
  });

  it('404: geweigerd, met wat er mis kan zijn bij een team', async () => {
    bff.routes[NAAR_TEAM] = () => ({ status: 404 });
    const f = await openAnderTeam();
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Overdragen van melding 2026-000002 is geweigerd: de melding ligt niet (meer) bij een team waarvan je teamleider ' +
        'bent, of het gekozen team bestaat niet meer. De lijst is opnieuw opgehaald.',
    );
  });
});

describe('andere antwoorden', () => {
  it('404: geweigerd, het formulier dicht, en de lijst opnieuw', async () => {
    legVast(() => ({ status: 404 }));
    const f = await openM2();
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Herverdelen van melding 2026-000002 is geweigerd: de melding ligt niet (meer) bij een team waarvan je teamleider ' +
        'bent, of de gekozen consulent is geen consulent in dat team. De lijst is opnieuw opgehaald.',
    );
    expect(screen.queryByRole('form')).toBeNull();
    expect(aantalKeerOpgehaald()).toBe(2);
  });

  it('409 toewijzing veranderd (besluit 11, V-HV1): niet gedaan, het formulier dicht, de lijst opnieuw', async () => {
    legVast(() => ({
      status: 409,
      lichaam: {
        message: 'De melding is intussen aan een ander toegewezen',
        error: 'Conflict',
        statusCode: 409,
        reden: 'toewijzing veranderd',
      },
    }));
    const f = await openM2();
    kies(f.getByRole('combobox', { name: 'Consulent' }), 'C-20');
    kies(f.getByRole('combobox', { name: 'Reden' }), 'afwezig');
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Herverdelen van melding 2026-000002 is niet gedaan: de melding ligt intussen bij een andere consulent. ' +
        'De lijst is opnieuw opgehaald. Huidige toewijzing: Fatima Synthetisch.',
    );
    expect(screen.queryByRole('form')).toBeNull();
    expect(aantalKeerOpgehaald()).toBe(2);
    await waitFor(async () => expect(document.activeElement).toBe(await knop('Herverdelen melding 2026-000002')));
  });

  // Review PR #248, punt 1: het formulier gaat dicht, en daarmee de knop Bevestigen die de focus had (WCAG 2.4.3).
  it('404, de melding staat na het opnieuw ophalen nog in de lijst: de focus op de knop van die regel', async () => {
    legVast(() => ({ status: 404 }));
    const f = await openM2();
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    await screen.findByRole('alert');
    await waitFor(async () => expect(document.activeElement).toBe(await knop('Herverdelen melding 2026-000002')));
  });

  it('404, de melding staat er na het opnieuw ophalen niet meer: de focus op de foutmelding', async () => {
    legVast(() => ({ status: 404 }));
    const f = await openM2();
    bff.routes['GET /api/teamwerkvoorraad'] = ok(zonderM2);
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    const fout = await screen.findByRole('alert');
    await waitFor(() => expect(focusOpFoutmelding(fout)).toBe(true));
    expect(screen.queryByRole('button', { name: 'Herverdelen melding 2026-000002' })).toBeNull();
  });

  // Review PR #249, punt 1: mislukt het opnieuw ophalen, dan zegt het bericht dat niet, en blijft de oude lijst staan,
  // met de knop van de regel; daar gaat de focus heen.
  it.each([
    [404, 'Herverdelen van melding 2026-000002 is geweigerd'],
    [504, 'Het is niet zeker of melding 2026-000002 is herverdeeld'],
  ])('%i en daarna lukt het opnieuw ophalen niet: dat staat erbij, en de focus op de knop', async (status, begin) => {
    legVast(() => ({ status }));
    const f = await openM2();
    bff.routes['GET /api/teamwerkvoorraad'] = () => ({ status: 500 });
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    const bericht = await screen.findByText(new RegExp(`^${begin}`));
    expect(bericht.textContent).not.toContain('is opnieuw opgehaald');
    expect(bericht.textContent).toMatch(/De lijst kon (ook )?niet opnieuw worden opgehaald/);
    expect(await screen.findByText(/De teamwerkvoorraad kon niet worden opgehaald/)).toBeDefined();
    await waitFor(async () => expect(document.activeElement).toBe(await knop('Herverdelen melding 2026-000002')));
  });

  it('even bezet (503): in het formulier, met wanneer opnieuw', async () => {
    legVast(() => ({ status: 503, headers: { 'Retry-After': '2' } }));
    const f = await openM2();
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    expect((await f.findByRole('alert')).textContent).toBe(
      'De melding is even bezet. Ze is niet herverdeeld; probeer het over 2 seconden opnieuw.',
    );
  });

  it('een verzoek dat niet de vorm heeft (400): in het formulier, met de grens van de toelichting', async () => {
    legVast(() => ({ status: 400, lichaam: { message: 'Ongeldig verzoek' } }));
    const f = await openM2();
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    expect((await f.findByRole('alert')).textContent).toBe(
      'Herverdelen is niet gelukt: het verzoek had niet de goede vorm. Een toelichting is hoogstens 500 tekens.',
    );
  });

  it.each([502, 504])(
    'geen duidelijk antwoord (%i): niet zeker, het formulier dicht, en de lijst opnieuw',
    async (status) => {
      legVast(() => ({ status }));
      const f = await openM2();
      fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Het is niet zeker of melding 2026-000002 is herverdeeld: er kwam geen duidelijk antwoord. De lijst is opnieuw ' +
          'opgehaald; kijk daar eerst voordat je het opnieuw probeert.',
      );
      expect(screen.queryByRole('form')).toBeNull();
      expect(aantalKeerOpgehaald()).toBe(2);
    },
  );

  it.each([502, 504])(
    'geen duidelijk antwoord (%i), de melding staat er nog: de focus op de knop van die regel',
    async (status) => {
      legVast(() => ({ status }));
      const f = await openM2();
      fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

      await screen.findByRole('alert');
      await waitFor(async () => expect(document.activeElement).toBe(await knop('Herverdelen melding 2026-000002')));
    },
  );

  it.each([502, 504])(
    'geen duidelijk antwoord (%i), de melding staat er niet meer: de focus op de foutmelding',
    async (status) => {
      legVast(() => ({ status }));
      const f = await openM2();
      bff.routes['GET /api/teamwerkvoorraad'] = ok(zonderM2);
      fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

      const fout = await screen.findByRole('alert');
      await waitFor(() => expect(focusOpFoutmelding(fout)).toBe(true));
    },
  );

  it('een andere fout (500): in het formulier', async () => {
    legVast(() => ({ status: 500 }));
    const f = await openM2();
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    expect((await f.findByRole('alert')).textContent).toBe('Herverdelen is niet gelukt. Probeer het opnieuw.');
  });

  it('bevestigen staat uit zolang de aanroep loopt, en een tweede klik doet niets', async () => {
    let klaar: (() => void) | undefined;
    bff.routes[POST_M2] = () => ({ status: 200, lichaam: naarDaan });
    const f = await openM2();
    const bevestigen = f.getByRole('button', { name: 'Bevestigen' });
    const echteFetch = globalThis.fetch;
    globalThis.fetch = (async (...args: Parameters<typeof fetch>) => {
      await new Promise<void>((r) => {
        klaar = r;
      });
      return echteFetch(...args);
    }) as typeof fetch;
    fireEvent.click(bevestigen);

    // NL Design System schakelt de knop uit met aria-disabled; het scherm negeert de klik zelf.
    expect(bevestigen.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(bevestigen);
    fireEvent.click(f.getByRole('button', { name: 'Annuleren' }));
    fireEvent.click(screen.getByRole('button', { name: 'Toewijzen melding 2026-000003' }));
    expect(screen.getByRole('form', { name: 'Melding 2026-000002 herverdelen' })).toBeDefined();
    globalThis.fetch = echteFetch;
    klaar?.();
    expect(await screen.findByText('Melding 2026-000002 is toegewezen aan Daan Synthetisch.')).toBeDefined();
    expect(bff.verzoeken.filter((v) => v.methode === 'POST')).toHaveLength(1);
  });
});

it('een collega was eerder, ook buiten de selectie is de actuele toewijzing terug te vinden', async () => {
  render(<App />);
  kies(await screen.findByRole('combobox', { name: 'Consulent' }), 'niemand');
  fireEvent.click(await knop('Toewijzen melding 2026-000003'));
  const f = within(await formulier('Melding 2026-000003 toewijzen'));
  kies(f.getByRole('combobox', { name: 'Consulent' }), 'C-20');
  bff.routes['POST /api/meldingen/M-3/herverdelen'] = () => ({
    status: 409,
    lichaam: {
      message: 'De melding is intussen aan een ander toegewezen',
      error: 'Conflict',
      statusCode: 409,
      reden: 'toewijzing veranderd',
    },
  });
  bff.routes['GET /api/teamwerkvoorraad'] = ok({
    ...teamwerkvoorraad,
    meldingen: teamwerkvoorraad.meldingen.map((m) => (m.id === 'M-3' ? { ...m, toegewezenAan: 'C-15' } : m)),
  });
  fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));
  const fout = await screen.findByRole('alert');
  expect(fout.textContent).toContain('Fatima Synthetisch');
  await waitFor(() => expect(focusOpFoutmelding(fout)).toBe(true));
  fireEvent.click(await knop('Toon 2026-000003 in de lijst'));
  await waitFor(async () => expect(document.activeElement).toBe(await knop('Herverdelen melding 2026-000003')));
  expect(aantalKeerOpgehaald()).toBe(2);
});
