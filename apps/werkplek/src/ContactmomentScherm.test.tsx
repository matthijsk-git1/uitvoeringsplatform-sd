import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { NUMMER_ZONDER_ELFPROEF, ONBEKEND_BSN, TESTINWONERS } from '../../api/src/personen/adapters/testinwoners';
import { App } from './App';
import { gebruikNepBff, type Route } from './test/nep-bff';
import { anoniemContactmoment, contactmomentAanInwoner } from './voorbeelden/contactmoment';
import { geregistreerdeMelding } from './voorbeelden/contactmomentmelding';
import { teamleider } from './voorbeelden/ik';

// Het contactmoment (W8) in elke toestand, op `/contactmoment` (R-019, R-VB2, ADR-0032). De werkplek toetst alleen
// de vorm; de API beslist. Het BSN gaat alleen in de body van het verzoek en staat daarna nergens meer: niet in het
// document, niet in het adres, niet in de opslag van de browser (dreigingsmodel contactmoment, CM10).

const bff = gebruikNepBff();

// De nummers komen uit de tabel met testinwoners van de API, de ene plek voor test-BSN's (plan-testgegevens-brp-v.md,
// stap B1). Het eerste kent de gemeente, het tweede niet.
const BSN_BEKEND = TESTINWONERS.kees.bsn;
const BSN_ONBEKEND = ONBEKEND_BSN;
// Negen cijfers die de elfproef niet halen. Geen BSN, dus de API weigert het met 400.
const GEEN_BSN = NUMMER_ZONDER_ELFPROEF;

const VASTLEGGEN = 'POST /api/contactmomenten';
const REGISTREREN = `POST /api/contactmomenten/${contactmomentAanInwoner.id}/melding`;
const AL_GEREGISTREERD = 'Dit contactmoment is al een melding.';

const antwoord =
  (status: number, lichaam?: unknown, headers?: Record<string, string>): Route =>
  () => ({ status, lichaam, ...(headers ? { headers } : {}) });

/** Geen verbinding: `fetch` gooit. */
const geenVerbinding: Route = () => {
  throw new TypeError('Failed to fetch');
};

const ONZEKER_VASTGELEGD =
  'Het is niet zeker of het contactmoment is vastgelegd: er kwam geen antwoord. Probeer het later opnieuw.';
const ONZEKER_GEREGISTREERD =
  'Het is niet zeker of het contactmoment als melding is geregistreerd: er kwam geen antwoord. Probeer het ' +
  'opnieuw; is het al een melding, dan staat dat hier.';

async function open(): Promise<void> {
  window.history.replaceState({}, '', '/contactmoment');
  render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'Contactmoment vastleggen' });
}

const bsnVeld = () => screen.getByRole('textbox', { name: /BSN/ }) as HTMLInputElement;
const vastleggen = () => fireEvent.click(screen.getByRole('button', { name: 'Contactmoment vastleggen' }));

function vulIn({ kanaal, bsn }: { kanaal?: string; bsn?: string }): void {
  if (kanaal) fireEvent.click(screen.getByRole('radio', { name: kanaal }));
  if (bsn !== undefined) fireEvent.change(bsnVeld(), { target: { value: bsn } });
}

/** De bodies van de verzoeken naar deze route, als JSON. */
const bodies = (route: string): unknown[] =>
  bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route).map((v) => v.body);

/** Het BSN staat nergens meer: niet in de HTML, niet in een veld, niet in het adres en niet in de opslag. */
function nergensMeer(bsn: string): void {
  expect(document.documentElement.outerHTML).not.toContain(bsn);
  expect(document.body.textContent).not.toContain(bsn);
  for (const veld of document.querySelectorAll('input')) expect(veld.value).not.toContain(bsn);
  expect(window.location.href).not.toContain(bsn);
  for (const opslag of [window.localStorage, window.sessionStorage]) {
    for (let i = 0; i < opslag.length; i++) {
      const sleutel = opslag.key(i) ?? '';
      expect(`${sleutel}=${opslag.getItem(sleutel) ?? ''}`).not.toContain(bsn);
    }
  }
}

/** De waarde naast een begrip in een gegevenslijst. */
const waarde = (begrip: string): string | null | undefined =>
  screen.getAllByRole('term').find((t) => t.textContent === begrip)?.nextElementSibling?.textContent;

beforeEach(() => {
  bff.ingelogd();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe('het lege formulier', () => {
  it('de uitleg, kanaal (drie), onderwerp (één, al gekozen), het BSN zonder automatisch aanvullen', async () => {
    await open();

    expect(screen.getByText(/voor een vraag die alleen over een algemene voorziening gaat/)).toBeDefined();
    expect(screen.getByText(/start geen termijn en komt niet in de werkvoorraad/)).toBeDefined();
    // Precies wat de bron zegt (R-019, B-008 par. 3.4): niet dat elke andere vraag een melding is (review #243, M1).
    expect(
      screen.getByText(
        'Een vraag over meer dan een algemene voorziening is geen contactmoment. Of het een melding is, beslist de ' +
          'inhoud van de vraag, niet het kanaal.',
      ),
    ).toBeDefined();
    expect(document.body.textContent).not.toMatch(/dan is het een melding/);
    const kanaal = within(screen.getByRole('group', { name: 'Kanaal' }));
    expect(kanaal.getAllByRole('radio').map((r) => r.closest('label')?.textContent?.trim())).toEqual([
      'Telefoon',
      'Balie',
      'E-mail',
    ]);
    expect(kanaal.getAllByRole('radio').some((r) => (r as HTMLInputElement).checked)).toBe(false);
    const onderwerp = within(screen.getByRole('group', { name: 'Onderwerp' }));
    expect(onderwerp.getAllByRole('radio')).toHaveLength(1);
    expect((onderwerp.getByRole('radio', { name: 'Algemene voorziening' }) as HTMLInputElement).checked).toBe(true);

    const bsn = bsnVeld();
    expect(bsn.getAttribute('type')).toBe('text');
    expect(bsn.getAttribute('autocomplete')).toBe('off');
    // Zonder naam gaat het veld nooit mee in een gewone formulierverzending (en dus nooit in een adres).
    expect(bsn.hasAttribute('name')).toBe(false);
    expect(bsn.value).toBe('');
    expect(document.getElementById(bsn.getAttribute('aria-describedby') ?? '')?.textContent).toMatch(
      /alleen bij een inwoner die de gemeente al kent/i,
    );
    expect(bff.verzoeken.some((v) => v.pad.startsWith('/api/'))).toBe(false);
  });

  it('de doelbalk: contact vastleggen, en wanneer er een regel in de audittrail komt', async () => {
    await open();

    expect(screen.getByText('Doel: contact vastleggen.')).toBeDefined();
    const uitleg = screen.getByText(/^Je legt een vraag vast die geen melding is/);
    expect(uitleg.textContent).toContain('Met een BSN komt het vastleggen met dit doel in de audittrail');
    expect(uitleg.textContent).toContain('een anoniem contactmoment niet');
  });

  it('in de kop: "Contactmoment vastleggen" als huidig scherm', async () => {
    await open();

    const link = within(screen.getByRole('banner')).getByRole('link', { name: 'Contactmoment vastleggen' });
    expect(link.getAttribute('href')).toBe('/contactmoment');
    expect(link.getAttribute('aria-current')).toBe('page');
  });
});

describe('de vorm toetst de werkplek zelf; dan geen verzoek', () => {
  it('zonder kanaal: een fout bij het kanaal', async () => {
    await open();

    vastleggen();

    expect(within(screen.getByRole('group', { name: 'Kanaal' })).getByText('Kies het kanaal.')).toBeDefined();
    expect(bff.verzoeken.some((v) => v.pad.startsWith('/api/'))).toBe(false);
    // De focus op het eerste keuzerondje: een schermlezer hoort de fout als beschrijving van de groep (M2).
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Telefoon' }));
  });

  it('zonder kanaal en met een fout BSN: de focus op het kanaal, het eerste foute veld', async () => {
    await open();
    vulIn({ bsn: '1234' });

    vastleggen();

    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Telefoon' }));
    expect(bsnVeld().getAttribute('aria-invalid')).toBe('true');
  });

  it.each(['12345678', '1234567890', '12345678a'])(
    'BSN %s is geen negen cijfers: een fout bij het veld',
    async (bsn) => {
      await open();
      vulIn({ kanaal: 'Telefoon', bsn });

      vastleggen();

      expect(bsnVeld().getAttribute('aria-invalid')).toBe('true');
      expect(
        screen.getByText('Een BSN heeft negen cijfers. Laat het veld leeg als de inwoner anoniem blijft.'),
      ).toBeDefined();
      expect(bff.verzoeken.some((v) => v.pad.startsWith('/api/'))).toBe(false);
      expect(document.activeElement).toBe(bsnVeld());
    },
  );

  it('spaties om het BSN tellen niet mee', async () => {
    bff.routes[VASTLEGGEN] = antwoord(201, contactmomentAanInwoner);
    await open();
    vulIn({ kanaal: 'Telefoon', bsn: ` ${BSN_BEKEND} ` });

    vastleggen();

    await screen.findByRole('region', { name: 'Vastgelegd' });
    expect(bodies(VASTLEGGEN)).toEqual([{ kanaal: 'telefoon', onderwerp: 'algemene voorziening', bsn: BSN_BEKEND }]);
  });
});

describe('anoniem vastleggen', () => {
  it('zonder BSN in de body; daarna kanaal, onderwerp, tijdstip, anoniem, en geen knop', async () => {
    bff.routes[VASTLEGGEN] = antwoord(201, anoniemContactmoment);
    await open();
    vulIn({ kanaal: 'Balie' });

    vastleggen();

    const vastgelegd = await screen.findByRole('region', { name: 'Vastgelegd' });
    expect(bodies(VASTLEGGEN)).toEqual([{ kanaal: 'balie', onderwerp: 'algemene voorziening' }]);
    const post = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(post?.headers.get('x-werkplek')).toBe('1');
    expect(screen.getByRole('status').textContent).toContain('Het contactmoment is vastgelegd.');
    expect(waarde('Kanaal')).toBe('Balie');
    expect(waarde('Onderwerp')).toBe('Algemene voorziening');
    expect(waarde('Tijdstip')).toBe('12 november 2026 om 09:05');
    expect(waarde('Inwoner')).toBe('Nee, anoniem');
    expect(within(vastgelegd).queryByRole('button')).toBeNull();
    expect(within(vastgelegd).getByText(/Een anoniem contactmoment kan geen melding worden/)).toBeDefined();
    // Het ID van het contactmoment staat niet op het scherm; het leeft alleen in het scherm.
    expect(document.body.textContent).not.toContain(anoniemContactmoment.id);
  });

  it('daarna is het formulier weer leeg, voor het volgende contact', async () => {
    bff.routes[VASTLEGGEN] = antwoord(201, anoniemContactmoment);
    await open();
    vulIn({ kanaal: 'Balie' });

    vastleggen();

    await screen.findByRole('region', { name: 'Vastgelegd' });
    expect((screen.getByRole('radio', { name: 'Balie' }) as HTMLInputElement).checked).toBe(false);
    expect((screen.getByRole('radio', { name: 'Algemene voorziening' }) as HTMLInputElement).checked).toBe(true);
  });
});

describe('vastleggen bij een inwoner die de gemeente kent', () => {
  it('het BSN alleen in de body, niet in het adres; daarna "aan een inwoner" zonder wie, en het BSN nergens meer', async () => {
    bff.routes[VASTLEGGEN] = antwoord(201, contactmomentAanInwoner);
    await open();
    vulIn({ kanaal: 'Telefoon', bsn: BSN_BEKEND });

    vastleggen();

    await screen.findByRole('region', { name: 'Vastgelegd' });
    expect(bodies(VASTLEGGEN)).toEqual([{ kanaal: 'telefoon', onderwerp: 'algemene voorziening', bsn: BSN_BEKEND }]);
    expect(bff.verzoeken.every((v) => !v.pad.includes(BSN_BEKEND))).toBe(true);
    expect(waarde('Kanaal')).toBe('Telefoon');
    expect(waarde('Tijdstip')).toBe('12 november 2026 om 16:40');
    expect(waarde('Inwoner')).toBe('Ja, aan een inwoner die de gemeente kent');
    expect(bsnVeld().value).toBe('');
    nergensMeer(BSN_BEKEND);
  });

  it('de knop registreren als melding, met de zin dat het alleen in dit scherm kan', async () => {
    bff.routes[VASTLEGGEN] = antwoord(201, contactmomentAanInwoner);
    await open();
    vulIn({ kanaal: 'Telefoon', bsn: BSN_BEKEND });

    vastleggen();

    const vastgelegd = within(await screen.findByRole('region', { name: 'Vastgelegd' }));
    const knop = vastgelegd.getByRole('button', { name: 'Registreren als melding' });
    expect(document.getElementById(knop.getAttribute('aria-describedby') ?? '')?.textContent).toMatch(
      /Dat kan alleen nu, in dit scherm/,
    );
  });
});

describe('registreren als melding', () => {
  beforeEach(() => {
    bff.routes[VASTLEGGEN] = antwoord(201, contactmomentAanInwoner);
  });

  async function totDeKnop(): Promise<HTMLElement> {
    await open();
    vulIn({ kanaal: 'Telefoon', bsn: BSN_BEKEND });
    vastleggen();
    return screen.findByRole('button', { name: 'Registreren als melding' });
  }

  it('zonder body, met de CSRF-header; daarna nummer, meldingsdatum en dat de melding wordt verdeeld, zonder link', async () => {
    bff.routes[REGISTREREN] = antwoord(201, geregistreerdeMelding);
    fireEvent.click(await totDeKnop());

    const melding = await screen.findByRole('region', { name: 'Geregistreerd als melding' });
    const post = bff.verzoeken.find((v) => `${v.methode} ${v.pad}` === REGISTREREN);
    expect(post?.body).toBeUndefined();
    expect(post?.headers.get('x-werkplek')).toBe('1');
    expect(waarde('Zaaknummer')).toBe(geregistreerdeMelding.zaaknummer);
    expect(waarde('Meldingsdatum')).toBe('12 november 2026');
    expect(within(melding).getByText(/de dag van het contactmoment/)).toBeDefined();
    expect(within(melding).getByText(/wordt verdeeld volgens de verdeelregel van het team/)).toBeDefined();
    expect(within(melding).getByText(/Ze komt dus niet per se bij jou\./)).toBeDefined();
    expect(within(melding).queryByRole('link')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Registreren als melding' })).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Het contactmoment is geregistreerd als melding.');
  });

  it.each([
    [409, AL_GEREGISTREERD, false],
    [404, 'Het contactmoment is niet gevonden. Het kan niet meer als melding worden geregistreerd.', false],
    [422, 'Dit contactmoment kan geen melding worden.', false],
    [403, 'Alleen een consulent kan een contactmoment als melding registreren.', false],
    [401, 'Je bent niet meer ingelogd. Log opnieuw in.', false],
    [500, 'Registreren als melding is niet gelukt. Probeer het opnieuw.', true],
    // Geen antwoord van de API: misschien wel gelukt; opnieuw kan, een tweede keer geeft 409 (K2).
    [502, ONZEKER_GEREGISTREERD, true],
    [504, ONZEKER_GEREGISTREERD, true],
  ])('%i: een fout, en de knop alleen nog als het opnieuw kan', async (status, tekst, knopBlijft) => {
    bff.routes[REGISTREREN] = antwoord(status, { message: 'van de API' });
    fireEvent.click(await totDeKnop());

    expect((await screen.findByRole('alert')).textContent).toBe(tekst);
    expect(screen.queryByText('van de API')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Registreren als melding' }) !== null).toBe(knopBlijft);
  });

  it('geen verbinding: niet zeker of het gelukt is; de knop blijft', async () => {
    bff.routes[REGISTREREN] = geenVerbinding;
    fireEvent.click(await totDeKnop());

    expect((await screen.findByRole('alert')).textContent).toBe(ONZEKER_GEREGISTREERD);
    expect(screen.getByRole('button', { name: 'Registreren als melding' })).toBeDefined();
  });

  it('201 met een antwoord dat niet past: wel geregistreerd, maar het nummer is niet bekend; geen knop', async () => {
    bff.routes[REGISTREREN] = antwoord(201, { ...geregistreerdeMelding, melding: 5 });
    fireEvent.click(await totDeKnop());

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Het contactmoment is geregistreerd als melding, maar het antwoord kon niet worden gelezen. Het nummer van ' +
        'de melding is daarom niet bekend.',
    );
    expect(screen.queryByRole('button', { name: 'Registreren als melding' })).toBeNull();
  });

  it('de ontvangstbevestiging toetst het scherm niet: ook met een andere vorm is de registratie gelukt', async () => {
    bff.routes[REGISTREREN] = antwoord(201, { ...geregistreerdeMelding, bevestiging: { regel: 'R-008', nieuw: 1 } });
    fireEvent.click(await totDeKnop());

    await screen.findByRole('region', { name: 'Geregistreerd als melding' });
    expect(waarde('Zaaknummer')).toBe(geregistreerdeMelding.zaaknummer);
  });

  it('503 met Retry-After: even bezet, opnieuw na zoveel seconden; de knop blijft', async () => {
    bff.routes[REGISTREREN] = antwoord(503, { message: 'Even bezet' }, { 'retry-after': '2' });
    fireEvent.click(await totDeKnop());

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Het is even bezet. Probeer het over 2 seconden opnieuw.',
    );
    expect(screen.getByRole('button', { name: 'Registreren als melding' })).toBeDefined();
  });
});

describe('een weigering bij het vastleggen', () => {
  it('422 met een BSN: de vaste zin zonder het BSN; het veld is leeg, het kanaal blijft', async () => {
    bff.routes[VASTLEGGEN] = antwoord(422, {
      statusCode: 422,
      message: 'de gemeente kent deze persoon niet; leg het contactmoment anoniem vast',
    });
    await open();
    vulIn({ kanaal: 'E-mail', bsn: BSN_ONBEKEND });

    vastleggen();

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Niet vastgelegd. Is de inwoner niet bekend bij de gemeente, leg het contactmoment dan vast zonder BSN.',
    );
    expect(bodies(VASTLEGGEN)).toEqual([{ kanaal: 'e-mail', onderwerp: 'algemene voorziening', bsn: BSN_ONBEKEND }]);
    expect(bsnVeld().value).toBe('');
    expect((screen.getByRole('radio', { name: 'E-mail' }) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByRole('region', { name: 'Vastgelegd' })).toBeNull();
    nergensMeer(BSN_ONBEKEND);
  });

  it('400 met een BSN: de API vindt de vorm niet goed (de elfproef); een vaste zin over het BSN, het veld is leeg', async () => {
    // Negen cijfers die de elfproef niet halen: de werkplek toetst alleen negen cijfers, de API weigert met 400.
    bff.routes[VASTLEGGEN] = antwoord(400, { statusCode: 400, message: 'Ongeldig contactmoment' });
    await open();
    vulIn({ kanaal: 'Telefoon', bsn: GEEN_BSN });

    vastleggen();

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Niet vastgelegd: de invoer klopt niet. Controleer het BSN en typ het opnieuw.',
    );
    expect(bodies(VASTLEGGEN)).toEqual([{ kanaal: 'telefoon', onderwerp: 'algemene voorziening', bsn: GEEN_BSN }]);
    expect(bsnVeld().value).toBe('');
    expect((screen.getByRole('radio', { name: 'Telefoon' }) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByRole('region', { name: 'Vastgelegd' })).toBeNull();
    nergensMeer(GEEN_BSN);
  });

  it('daarna zonder BSN vastleggen: anoniem', async () => {
    let keer = 0;
    bff.routes[VASTLEGGEN] = () => (keer++ === 0 ? { status: 422 } : { status: 201, lichaam: anoniemContactmoment });
    await open();
    vulIn({ kanaal: 'Balie', bsn: BSN_ONBEKEND });
    vastleggen();
    await screen.findByRole('alert');

    vastleggen();

    await screen.findByRole('region', { name: 'Vastgelegd' });
    expect(bodies(VASTLEGGEN)[1]).toEqual({ kanaal: 'balie', onderwerp: 'algemene voorziening' });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    [422, 'Niet vastgelegd. Kies het kanaal en het onderwerp opnieuw.'],
    [400, 'Niet vastgelegd: de invoer klopt niet. Kies het kanaal en het onderwerp opnieuw.'],
    [403, 'Alleen een consulent kan een contactmoment vastleggen.'],
    [401, 'Je bent niet meer ingelogd. Log opnieuw in.'],
    [500, 'Het contactmoment is niet vastgelegd. Probeer het opnieuw.'],
    [503, 'Het is even bezet. Probeer het zo opnieuw.'],
    // Geen antwoord van de API (de BFF: 502 of na 10 seconden 504): misschien wel vastgelegd (K2).
    [502, ONZEKER_VASTGELEGD],
    [504, ONZEKER_VASTGELEGD],
  ])('%i zonder BSN: een fout met een vaste zin', async (status, tekst) => {
    bff.routes[VASTLEGGEN] = antwoord(status, { message: 'van de API' });
    await open();
    vulIn({ kanaal: 'Balie' });

    vastleggen();

    expect((await screen.findByRole('alert')).textContent).toBe(tekst);
    expect(screen.queryByText('van de API')).toBeNull();
  });

  it.each([400, 403, 401, 500, 502, 503, 504, 'geen verbinding'] as const)(
    '%s met een BSN: ook dan is het veld leeg en staat het nergens',
    async (status) => {
      bff.routes[VASTLEGGEN] = status === 'geen verbinding' ? geenVerbinding : antwoord(status);
      await open();
      vulIn({ kanaal: 'Telefoon', bsn: BSN_BEKEND });

      vastleggen();

      await screen.findByRole('alert');
      expect(bsnVeld().value).toBe('');
      nergensMeer(BSN_BEKEND);
    },
  );

  it('geen verbinding: niet zeker of het is vastgelegd (K4)', async () => {
    bff.routes[VASTLEGGEN] = geenVerbinding;
    await open();
    vulIn({ kanaal: 'Balie' });

    vastleggen();

    expect((await screen.findByRole('alert')).textContent).toBe(ONZEKER_VASTGELEGD);
    expect((screen.getByRole('radio', { name: 'Balie' }) as HTMLInputElement).checked).toBe(true);
  });

  it('201 met een antwoord dat niet past: wel vastgelegd, maar niet te registreren; het BSN nergens', async () => {
    bff.routes[VASTLEGGEN] = antwoord(201, { ...contactmomentAanInwoner, kanaal: 'fax' });
    await open();
    vulIn({ kanaal: 'Telefoon', bsn: BSN_BEKEND });

    vastleggen();

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Het contactmoment is vastgelegd, maar het antwoord kon niet worden gelezen. Als melding registreren kan ' +
        'daarom niet vanuit dit scherm.',
    );
    expect(screen.queryByRole('button', { name: 'Registreren als melding' })).toBeNull();
    nergensMeer(BSN_BEKEND);
  });
});

describe('opnieuw vastleggen terwijl er nog een contactmoment op het scherm staat (K1)', () => {
  it('lukt het nieuwe niet, dan blijft het vorige staan, met de knop registreren', async () => {
    let keer = 0;
    bff.routes[VASTLEGGEN] = () => (keer++ === 0 ? { status: 201, lichaam: contactmomentAanInwoner } : { status: 422 });
    await open();
    vulIn({ kanaal: 'Telefoon', bsn: BSN_BEKEND });
    vastleggen();
    await screen.findByRole('button', { name: 'Registreren als melding' });

    vulIn({ kanaal: 'Balie', bsn: BSN_ONBEKEND });
    vastleggen();

    await screen.findByRole('alert');
    expect(waarde('Kanaal')).toBe('Telefoon');
    expect(waarde('Inwoner')).toBe('Ja, aan een inwoner die de gemeente kent');
    expect(screen.getByRole('button', { name: 'Registreren als melding' })).toBeDefined();
    nergensMeer(BSN_ONBEKEND);
  });

  it('lukt het nieuwe wel, dan staat alleen het nieuwe er', async () => {
    let keer = 0;
    bff.routes[VASTLEGGEN] = () =>
      keer++ === 0 ? { status: 201, lichaam: contactmomentAanInwoner } : { status: 201, lichaam: anoniemContactmoment };
    await open();
    vulIn({ kanaal: 'Telefoon', bsn: BSN_BEKEND });
    vastleggen();
    await screen.findByRole('button', { name: 'Registreren als melding' });

    vulIn({ kanaal: 'Balie' });
    vastleggen();

    await screen.findByText(/Een anoniem contactmoment kan geen melding worden/);
    expect(screen.getAllByRole('region', { name: 'Vastgelegd' })).toHaveLength(1);
    expect(waarde('Kanaal')).toBe('Balie');
    expect(screen.queryByRole('button', { name: 'Registreren als melding' })).toBeNull();
  });
});

describe('alleen voor een consulent', () => {
  it('een teamleider: geen link in de kop, geen formulier en geen verzoek', async () => {
    bff.ingelogd(teamleider);
    window.history.replaceState({}, '', '/contactmoment');
    render(<App />);

    await screen.findByRole('banner');
    expect(screen.queryByRole('link', { name: 'Contactmoment vastleggen' })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(bff.verzoeken.some((v) => v.pad.startsWith('/api/'))).toBe(false);
  });
});
