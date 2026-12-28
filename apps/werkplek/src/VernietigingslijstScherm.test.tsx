import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { celtekst } from './test/celtekst';
import { gebruikNepBff, ok } from './test/nep-bff';
import { consulent, teamleider } from './voorbeelden/ik';
import { geenUitgezonderd, tweeUitgezonderd } from './voorbeelden/uitgezonderdezaken';
import { beideAkkoord, leeg, naUitzonderen, tweeZaken } from './voorbeelden/vernietigingslijst';

// De vernietigingslijst (R-035, ADR-0041) op `/vernietigingslijst`, in elke toestand.

const bff = gebruikNepBff();

const LIJST = 'GET /api/vernietigingslijst';
const UITGEZONDERD = 'GET /api/vernietigingslijst/uitgezonderd';
const AKKOORD = 'POST /api/vernietigingslijst/M-4/akkoord';
const UITZONDEREN = 'POST /api/vernietigingslijst/M-4/uitzonderen';

function open(zoek = ''): void {
  window.history.replaceState({}, '', `/vernietigingslijst${zoek}`);
  render(<App />);
}

const tabel = () => screen.findByRole('table', { name: /^Vernietigingslijst/ });

/** Per rij de tekst van elke cel. */
async function rijen(): Promise<string[][]> {
  return within(await tabel())
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell').map(celtekst));
}

const status = () => screen.getByRole('status').textContent;
const knop = (naam: string | RegExp) => screen.findByRole('button', { name: naam });
const wijzigend = () => bff.verzoeken.filter((v) => v.methode === 'POST');

/** Opent het formulier voor M-4 en vult het in. */
async function vulUitzonderingIn(reden: string, einddatum: string): Promise<void> {
  fireEvent.click(await knop('Uitzonderen: zaak 2026-000004 nog niet vernietigen'));
  fireEvent.change(await screen.findByLabelText(/^Reden/), { target: { value: reden } });
  fireEvent.change(screen.getByLabelText(/^Einddatum/), { target: { value: einddatum } });
}

const verstuur = async () => fireEvent.click(await knop('Zaak uitzonderen'));

beforeEach(() => {
  bff.ingelogd(teamleider);
  bff.routes[LIJST] = ok(tweeZaken);
  bff.routes[UITGEZONDERD] = ok(geenUitgezonderd);
});

describe('de vernietigingslijst (ingelogd als teamleider)', () => {
  it('elke zaak met de vaste velden, in de volgorde van de API, zonder link naar de zaak', async () => {
    open();

    expect(await rijen()).toEqual([
      [
        '2026-000004',
        '8.1.1 Wmo-voorziening verstrekt',
        'Wmo 2015 art. 5.3.4',
        '18 december 2026',
        '18 december 2041',
        '17 december 2027',
        'Wacht op controle',
        'AkkoordUitzonderen',
      ],
      [
        '2026-000009',
        '8.1.1 Wmo-voorziening verstrekt',
        'Wmo 2015 art. 5.3.4',
        '1 februari 2027',
        '1 februari 2042',
        'Niet bekend',
        'Akkoord',
        'Uitzonderen',
      ],
    ]);
    expect(screen.getByRole('heading', { level: 1, name: 'Vernietigingslijst' })).toBeDefined();
    expect(within(await tabel()).queryAllByRole('link')).toHaveLength(0);
    expect(screen.getByText(/Hier wordt niets vernietigd/)).toBeDefined();
  });

  it('de doelbalk noemt het doel bewaartermijn bewaken, en de kop wijst het scherm aan', async () => {
    open();

    await tabel();
    expect(screen.getByText('Doel: bewaartermijn bewaken.')).toBeDefined();
    const links = within(screen.getByRole('navigation', { name: 'Werkplek' })).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual([
      'Teamwerkvoorraad',
      'Werk overdragen',
      'Afwezigheid',
      'Vernietigingslijst',
    ]);
    expect(links[3]?.getAttribute('aria-current')).toBe('page');
  });

  it('een lege lijst zegt dat er niets op staat', async () => {
    bff.routes[LIJST] = ok(leeg);
    open();

    expect(await screen.findByText('Er staan geen zaken van jouw teams op de vernietigingslijst.')).toBeDefined();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('een fout bij het ophalen is een alert', async () => {
    bff.routes[LIJST] = () => ({ status: 500 });
    open();

    expect((await screen.findByRole('alert')).textContent).toContain('kon niet worden opgehaald');
  });

  it('een consulent zonder de rol teamleider krijgt het scherm niet', async () => {
    bff.ingelogd(consulent);
    open();

    await screen.findByRole('navigation', { name: 'Werkplek' });
    expect(screen.queryByRole('heading', { level: 1, name: 'Vernietigingslijst' })).toBeNull();
    expect(bff.verzoeken.some((v) => v.pad.startsWith('/api/vernietigingslijst'))).toBe(false);
  });

  it('met een peildatum: de lijst van die dag, zonder knoppen', async () => {
    open('?peildatum=2042-03-02');

    await tabel();
    expect(bff.verzoeken.some((v) => v.pad === '/api/vernietigingslijst?peildatum=2042-03-02')).toBe(true);
    expect(screen.queryByRole('button', { name: /^Akkoord/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Uitzonderen/ })).toBeNull();
    expect(screen.getByText(/Je ziet de lijst van 2 maart 2042\./)).toBeDefined();
  });
});

describe('akkoord geven', () => {
  it('één klik: het verzoek met de CSRF-header, de zin in de statusregio en de lijst opnieuw', async () => {
    bff.routes[AKKOORD] = () => {
      bff.routes[LIJST] = ok(beideAkkoord);
      return { status: 200, lichaam: beideAkkoord.zaken[0] };
    };
    open();

    fireEvent.click(await knop('Akkoord op het vernietigen van zaak 2026-000004'));

    await waitFor(() =>
      expect(status()).toBe(
        'Akkoord op het vernietigen van zaak 2026-000004 is vastgelegd. Beheer kan de zaak vernietigen.',
      ),
    );
    expect(wijzigend()).toHaveLength(1);
    expect(wijzigend()[0]?.headers.get('X-Werkplek')).toBe('1');
    await waitFor(async () => expect((await rijen()).map((r) => r[6])).toEqual(['Akkoord', 'Akkoord']));
    expect(screen.queryByRole('button', { name: /^Akkoord/ })).toBeNull();
  });

  it.each([
    [409, { reden: 'al akkoord' }, 'Zaak 2026-000004 had al akkoord.'],
    [
      409,
      { reden: 'niet op de lijst' },
      'Zaak 2026-000004 staat niet meer op de vernietigingslijst. Er is niets vastgelegd.',
    ],
    [404, {}, 'Zaak 2026-000004 is niet (meer) van een van jouw teams. Er is niets vastgelegd.'],
    [500, {}, 'Akkoord geven op zaak 2026-000004 is niet gelukt. Probeer het opnieuw.'],
  ])('een %i %j zegt wat er aan de hand is', async (code, lichaam, zin) => {
    bff.routes[AKKOORD] = () => ({ status: code, lichaam });
    open();

    fireEvent.click(await knop('Akkoord op het vernietigen van zaak 2026-000004'));

    await waitFor(() => expect(status()).toBe(zin));
  });

  it('even bezet (503): de zin noemt na hoeveel seconden', async () => {
    bff.routes[AKKOORD] = () => ({ status: 503, headers: { 'Retry-After': '2' } });
    open();

    fireEvent.click(await knop('Akkoord op het vernietigen van zaak 2026-000004'));

    await waitFor(() => expect(status()).toBe('Zaak 2026-000004 is even bezet. Probeer het over 2 seconden opnieuw.'));
  });
});

describe('uitzonderen', () => {
  it('het formulier vraagt een reden en een einddatum, en stuurt beide', async () => {
    bff.routes[UITZONDEREN] = () => {
      bff.routes[LIJST] = ok(naUitzonderen);
      return { status: 200, lichaam: { zaak: 'M-4', uitgezonderdTotEnMet: '2027-06-30' } };
    };
    open();

    await vulUitzonderingIn('Er loopt een bezwaar.', '2027-06-30');
    expect(
      screen.getByRole('heading', { level: 2, name: 'Zaak 2026-000004 uitzonderen van vernietigen' }),
    ).toBeDefined();
    await verstuur();

    await waitFor(() =>
      expect(status()).toBe('Zaak 2026-000004 is uitgezonderd van vernietigen tot en met 30 juni 2027.'),
    );
    expect(wijzigend()).toHaveLength(1);
    expect(wijzigend()[0]?.body).toEqual({ reden: 'Er loopt een bezwaar.', einddatum: '2027-06-30' });
    expect(wijzigend()[0]?.headers.get('X-Werkplek')).toBe('1');
    await waitFor(async () => expect((await rijen()).map((r) => r[0])).toEqual(['2026-000009']));
    expect(screen.queryByRole('heading', { name: /uitzonderen van vernietigen$/ })).toBeNull();
  });

  it('zonder reden en zonder einddatum: de fout bij elk veld, en geen verzoek', async () => {
    open();

    fireEvent.click(await knop('Uitzonderen: zaak 2026-000004 nog niet vernietigen'));
    await verstuur();

    expect(await screen.findByText('Vul een reden in.')).toBeDefined();
    expect(screen.getByText('Vul een einddatum in.')).toBeDefined();
    expect(wijzigend()).toHaveLength(0);
  });

  it('een reden van meer dan 500 tekens: de fout bij het veld, en geen verzoek', async () => {
    open();

    await vulUitzonderingIn('x'.repeat(501), '2027-06-30');
    await verstuur();

    expect(await screen.findByText('De reden is te lang: hoogstens 500 tekens.')).toBeDefined();
    expect(wijzigend()).toHaveLength(0);
  });

  it('de API weigert de einddatum (422): de fout bij het veld, het formulier blijft open', async () => {
    bff.routes[UITZONDEREN] = () => ({ status: 422, lichaam: { reden: 'einddatum niet in de toekomst' } });
    open();

    await vulUitzonderingIn('Er loopt een bezwaar.', '2020-01-01');
    await verstuur();

    expect(await screen.findByText('Kies een einddatum na vandaag.')).toBeDefined();
    expect((screen.getByLabelText(/^Reden/) as HTMLTextAreaElement).value).toBe('Er loopt een bezwaar.');
    expect(status()).toBe('');
  });

  it('niet meer op de lijst (409): de zin in de statusregio, het formulier dicht', async () => {
    bff.routes[UITZONDEREN] = () => ({ status: 409, lichaam: { reden: 'niet op de lijst' } });
    open();

    await vulUitzonderingIn('Er loopt een bezwaar.', '2027-06-30');
    await verstuur();

    await waitFor(() =>
      expect(status()).toBe('Zaak 2026-000004 staat niet meer op de vernietigingslijst. Er is niets vastgelegd.'),
    );
    expect(screen.queryByRole('heading', { name: /uitzonderen van vernietigen$/ })).toBeNull();
  });

  it('even bezet (503): het formulier blijft open met de invoer', async () => {
    bff.routes[UITZONDEREN] = () => ({ status: 503, headers: { 'Retry-After': '2' } });
    open();

    await vulUitzonderingIn('Er loopt een bezwaar.', '2027-06-30');
    await verstuur();

    await waitFor(() => expect(status()).toBe('Zaak 2026-000004 is even bezet. Probeer het over 2 seconden opnieuw.'));
    expect((screen.getByLabelText(/^Reden/) as HTMLTextAreaElement).value).toBe('Er loopt een bezwaar.');
  });

  it('zolang een verzoek loopt, opent geen andere zaak het formulier: het antwoord hoort bij deze zaak', async () => {
    bff.routes[UITZONDEREN] = () => ({ status: 422, lichaam: { reden: 'einddatum niet in de toekomst' } });
    open();

    await vulUitzonderingIn('Er loopt een bezwaar.', '2020-01-01');
    const wachtend: (() => void)[] = [];
    const nep = globalThis.fetch;
    vi.stubGlobal('fetch', async (...args: Parameters<typeof fetch>) => {
      if (args[1]?.method === 'POST') await new Promise<void>((r) => wachtend.push(r));
      return nep(...args);
    });
    await verstuur();
    await waitFor(() => expect(wachtend).toHaveLength(1));

    // Het verzoek is onderweg: de knoppen van elke rij staan uit, ook die van de andere zaak.
    const andere = screen.getByRole('button', { name: 'Uitzonderen: zaak 2026-000009 nog niet vernietigen' });
    // NL Design System schakelt de knop uit met aria-disabled; het scherm negeert de klik zelf.
    expect(andere.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(andere);

    wachtend[0]?.();
    expect(await screen.findByText('Kies een einddatum na vandaag.')).toBeDefined();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Zaak 2026-000004 uitzonderen van vernietigen' }),
    ).toBeDefined();
    expect((screen.getByLabelText(/^Reden/) as HTMLTextAreaElement).value).toBe('Er loopt een bezwaar.');
  });

  it('annuleren sluit het formulier zonder verzoek', async () => {
    open();

    fireEvent.click(await knop('Uitzonderen: zaak 2026-000004 nog niet vernietigen'));
    fireEvent.click(await knop('Annuleren'));

    expect(screen.queryByRole('heading', { name: /uitzonderen van vernietigen$/ })).toBeNull();
    expect(wijzigend()).toHaveLength(0);
  });
});

describe('de uitgezonderde zaken (GC-267 en GC-268)', () => {
  const WIJZIGEN = 'POST /api/vernietigingslijst/M-5/uitzonderen';
  const KNOP = 'Andere einddatum kiezen voor zaak 2026-000005';
  const overzicht = () => screen.findByRole('table', { name: /^Uitgezonderd van vernietigen/ });
  const opgehaald = (pad: string) => bff.verzoeken.filter((v) => v.methode === 'GET' && v.pad === pad).length;

  beforeEach(() => {
    bff.routes[UITGEZONDERD] = ok(tweeUitgezonderd);
  });

  it('toont tot wanneer, waarom en wie het vastlegde, zonder link naar de zaak', async () => {
    open();

    const cellen = within(await overzicht())
      .getAllByRole('row')
      .slice(1)
      .map((r) => within(r).getAllByRole('cell').map(celtekst));
    expect(cellen).toEqual([
      [
        '2026-000005Laatste wijziging 21 december 2026',
        '30 juni 2042',
        'Er loopt nog een klacht over de behandeling. Die is naar verwachting in juni klaar.',
        'Tara Synthetisch6 januari 2042',
        'Andere einddatum',
      ],
      [
        '2026-000002Laatste wijziging 15 december 2026',
        '31 januari 2043',
        'Nodig voor een onderzoek van de rekenkamer.',
        'Naam onbekend17 december 2041',
        'Andere einddatum',
      ],
    ]);
    expect(within(await overzicht()).queryAllByRole('link')).toEqual([]);
  });

  it('zegt het als er geen is, ook als de lijst erboven leeg is', async () => {
    bff.routes[LIJST] = ok(leeg);
    bff.routes[UITGEZONDERD] = ok(geenUitgezonderd);
    open();

    expect(await screen.findByText('Er is geen zaak van jouw teams uitgezonderd.')).toBeDefined();
  });

  it('een storing in het overzicht laat de lijst staan', async () => {
    bff.routes[UITGEZONDERD] = () => ({ status: 500 });
    open();

    expect((await screen.findByRole('alert')).textContent).toMatch(/uitgezonderde zaken konden niet/);
    expect(await rijen()).toHaveLength(2);
  });

  it('met een peildatum: het overzicht van die dag, zonder knoppen', async () => {
    open('?peildatum=2042-03-02');

    await overzicht();
    expect(opgehaald('/api/vernietigingslijst/uitgezonderd?peildatum=2042-03-02')).toBe(1);
    expect(screen.queryByRole('button', { name: /einddatum/ })).toBeNull();
  });

  it('na het uitzonderen komt ook het overzicht opnieuw op, na een akkoord niet', async () => {
    bff.routes[AKKOORD] = ok(beideAkkoord.zaken[0]);
    bff.routes[UITZONDEREN] = ok({ zaak: 'M-4', uitgezonderdTotEnMet: '2042-06-30' });
    open();

    fireEvent.click(await knop('Akkoord op het vernietigen van zaak 2026-000004'));
    await waitFor(() => expect(opgehaald('/api/vernietigingslijst')).toBe(2));
    expect(opgehaald('/api/vernietigingslijst/uitgezonderd')).toBe(1);
    await waitFor(async () =>
      expect((await knop(/^Uitzonderen: zaak 2026-000004/)).getAttribute('aria-disabled')).not.toBe('true'),
    );
    await vulUitzonderingIn('Er loopt een klacht.', '2042-06-30');
    await verstuur();
    await waitFor(() => expect(opgehaald('/api/vernietigingslijst/uitgezonderd')).toBe(2));
  });

  it('wijzigt de einddatum met een eigen reden, en noemt de uitzondering die er stond', async () => {
    bff.routes[WIJZIGEN] = ok({ zaak: 'M-5', uitgezonderdTotEnMet: '2042-04-30' });
    open();

    fireEvent.click(await knop(KNOP));
    const dag = screen.getByLabelText(/^Einddatum/) as HTMLInputElement;
    expect(dag.value).toBe('2042-06-30');
    fireEvent.click(await knop('Einddatum wijzigen'));
    expect(await screen.findByText('Vul een reden in.')).toBeDefined();
    expect(wijzigend()).toHaveLength(0);
    fireEvent.change(screen.getByLabelText(/^Reden/), { target: { value: 'De klacht is bijna klaar.' } });
    fireEvent.change(dag, { target: { value: '2042-04-30' } });
    fireEvent.click(await knop('Einddatum wijzigen'));

    await waitFor(() =>
      expect(status()).toBe('Zaak 2026-000005 is uitgezonderd van vernietigen tot en met 30 april 2042.'),
    );
    expect(wijzigend().map((v) => v.body)).toEqual([
      { reden: 'De klacht is bijna klaar.', einddatum: '2042-04-30', vervangt: 12 },
    ]);
    await waitFor(() => expect(opgehaald('/api/vernietigingslijst/uitgezonderd')).toBe(2));
    // De lijst erboven verandert niet; opnieuw ophalen geeft alleen auditregels.
    expect(opgehaald('/api/vernietigingslijst')).toBe(1);
    expect(screen.queryByLabelText(/^Reden/)).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('status'));
  });

  it('wijzigde een ander haar intussen (409), dan zegt het scherm dat en komen beide opnieuw op', async () => {
    bff.routes[WIJZIGEN] = () => ({ status: 409, lichaam: { reden: 'uitzondering geldt niet meer' } });
    open();

    fireEvent.click(await knop(KNOP));
    fireEvent.change(screen.getByLabelText(/^Reden/), { target: { value: 'De klacht is bijna klaar.' } });
    fireEvent.click(await knop('Einddatum wijzigen'));

    await waitFor(() =>
      expect(status()).toBe(
        'De uitzondering van zaak 2026-000005 is intussen gewijzigd of voorbij. Er is niets vastgelegd.',
      ),
    );
    await waitFor(() => expect(opgehaald('/api/vernietigingslijst')).toBe(2));
    expect(opgehaald('/api/vernietigingslijst/uitgezonderd')).toBe(2);
  });

  it('één formulier tegelijk; annuleren zet de focus terug op de knop', async () => {
    open();

    fireEvent.click(await knop('Uitzonderen: zaak 2026-000004 nog niet vernietigen'));
    fireEvent.click(await knop(KNOP));
    expect(screen.getAllByLabelText(/^Reden/)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Zaak uitzonderen' })).toBeNull();
    fireEvent.click(await knop('Annuleren'));

    await waitFor(async () => expect(document.activeElement).toBe(await knop(KNOP)));
    expect(wijzigend()).toHaveLength(0);
  });
});
