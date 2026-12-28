import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import type { Document } from './bff/documenten';
import { celtekst } from './test/celtekst';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { kees } from './voorbeelden/client';
import {
  fotoVanDeConsulent,
  medischAdvies,
  offerte,
  offerteMetBewaring,
  offerteZonderCategorie,
  persoonlijkPlan,
} from './voorbeelden/documenten';

// De documenten bij een melding (W5; R-018, R-020) in elke toestand, op `/meldingen/:id/documenten`.

const bff = gebruikNepBff();

const LIJST = 'GET /api/meldingen/M-1/documenten';
/** Het antwoord op `LIJST`, met deze documenten. */
const lijst = (documenten: unknown[]) => ({ zaaknummer: '2026-000001', cliënt: kees, documenten });
const TOEVOEGEN = 'POST /api/meldingen/M-1/documenten';
const vrijgeven = (id: string) => `POST /api/meldingen/M-1/documenten/${id}/vrijgeven`;

/** Een synthetisch bestand: de eerste bytes van een PDF, met verzonnen tekst. */
const pdf = (grootte = 64, type = 'application/pdf') =>
  new File([new Uint8Array(grootte).fill(0x20).map((b, i) => [0x25, 0x50, 0x44, 0x46, 0x2d][i] ?? b)], 'plan.pdf', {
    type,
  });

/** Opent de documenten en wacht tot de lijst (of de lege lijst) er staat. */
async function open(id = 'M-1', zoek = ''): Promise<void> {
  window.history.replaceState({}, '', `/meldingen/${id}/documenten${zoek}`);
  render(<App />);
  await screen.findByRole('region', { name: 'Document toevoegen' });
}

/** De tekst in het live-gebied voor bevestigingen, zodra die er staat. */
async function status(): Promise<string | null> {
  await waitFor(() => expect(screen.getByRole('status').textContent).not.toBe(''));
  return screen.getByRole('status').textContent;
}

const tabel = () => screen.getByRole('table', { name: 'Documenten bij melding 2026-000001' });
const rijen = () => within(tabel()).getAllByRole('row').slice(1);
const cellen = (rij: HTMLElement) => within(rij).getAllByRole('cell').map(celtekst);

/** Vult het formulier in; zonder waarde blijft een veld leeg. */
function vulIn({
  bestand,
  soort,
  herkomst,
  omschrijving,
}: {
  bestand?: File;
  soort?: string;
  herkomst?: string;
  omschrijving?: string;
}): void {
  if (bestand) fireEvent.change(screen.getByLabelText('Bestand'), { target: { files: [bestand] } });
  if (soort) fireEvent.click(within(screen.getByRole('group', { name: 'Soort' })).getByLabelText(soort));
  if (herkomst) fireEvent.click(within(screen.getByRole('group', { name: 'Herkomst' })).getByLabelText(herkomst));
  if (omschrijving !== undefined)
    fireEvent.change(screen.getByLabelText('Omschrijving van het document'), { target: { value: omschrijving } });
}

const voegToe = () => fireEvent.click(screen.getByRole('button', { name: 'Document toevoegen' }));

/** De foutmelding bij een veld (via `aria-describedby`). */
function foutBij(veld: HTMLElement): string | null | undefined {
  const ids = veld.getAttribute('aria-describedby')?.split(' ') ?? [];
  return ids.map((id) => document.getElementById(id)).find((e) => e?.id.endsWith('-fout'))?.textContent;
}

beforeEach(() => {
  bff.ingelogd();
  bff.routes[LIJST] = ok(lijst([offerte, medischAdvies, persoonlijkPlan]));
});

describe('de lijst', () => {
  it('per document de omschrijving, soort, herkomst, dag, het bestand en of de inwoner het ziet', async () => {
    await open();

    expect(screen.getByRole('heading', { level: 1, name: 'Melding 2026-000001, documenten' })).toBeDefined();
    expect(screen.getByText('Cliënt: Kees de Hoop, geboren op 19 april 1967')).toBeDefined();
    expect(
      within(tabel())
        .getAllByRole('columnheader')
        .map((k) => k.textContent),
    ).toEqual(['Omschrijving', 'Soort', 'Herkomst', 'Toegevoegd op', 'Bestand', 'Ziet de inwoner het?', 'Vrijgeven']);
    expect(rijen().map((r) => cellen(r).slice(0, 6))).toEqual([
      ['Synthetisch: offerte traplift', 'Offerte', 'Externe partij', '19 oktober 2026', 'PDF, 240\u00a0kB', 'nee'],
      [
        'Synthetisch: advies over de trap naar de voordeur',
        'Medisch advies',
        'Externe partij',
        '26 oktober 2026',
        'PDF, 1,5\u00a0MB',
        'ja',
      ],
      ['persoonlijk plan', 'Persoonlijk plan', 'Inwoner', '21 oktober 2026', 'JPEG, 800\u00a0kB', 'nee'],
    ]);
  });

  it('de omschrijving is een link naar de inhoud, als bijlage; het scherm toont de inhoud nooit zelf', async () => {
    await open();

    const link = within(tabel()).getByRole('link', { name: 'Synthetisch: offerte traplift' });
    expect(link.getAttribute('href')).toBe('/api/meldingen/M-1/documenten/DOC-1');
    expect(link.hasAttribute('download')).toBe(true);
    expect(document.querySelector('iframe, embed, object, img')).toBeNull();
  });

  it('een knop Vrijgeven alleen bij een document dat de inwoner nog niet ziet', async () => {
    await open();

    const [eerste, tweede, derde] = rijen();
    expect(
      within(eerste as HTMLElement).getByRole('button', { name: 'Vrijgeven: Synthetisch: offerte traplift' }),
    ).toBeDefined();
    expect(within(tweede as HTMLElement).queryByRole('button')).toBeNull();
    expect(within(derde as HTMLElement).getByRole('button', { name: 'Vrijgeven: persoonlijk plan' })).toBeDefined();
  });

  it('één verzoek naar de API, de doelbalk en de link naar het overzicht, met de peildatum', async () => {
    await open('M-1', '?peildatum=2026-11-16');

    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).map((v) => v.pad)).toEqual([
      '/api/meldingen/M-1/documenten?peildatum=2026-11-16',
    ]);
    expect(screen.getByText('Doel: onderzoek.')).toBeDefined();
    expect(screen.getByText(/Elk document in de lijst telt als een raadpleging/)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Overzicht' }).getAttribute('href')).toBe(
      '/meldingen/M-1?peildatum=2026-11-16',
    );
  });

  it('leeg: dat staat er, zonder tabel, met het formulier', async () => {
    bff.routes[LIJST] = ok(lijst([]));
    await open();

    expect(screen.getByText('Er zijn nog geen documenten bij deze melding.')).toBeDefined();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByRole('button', { name: 'Document toevoegen' })).toBeDefined();
  });

  it('niet gevonden of niet aan jou toegewezen: een melding, geen lijst en geen formulier', async () => {
    window.history.replaceState({}, '', '/meldingen/M-2/documenten');
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Deze melding is niet gevonden of niet aan jou toegewezen.',
    );
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Document toevoegen' })).toBeNull();
    // De doelbalk staat er wel: de poging staat met hetzelfde doel in de audit.
    expect(screen.getByText('Doel: onderzoek.')).toBeDefined();
  });

  it('lukt het ophalen niet, of past het antwoord niet bij het schema: een foutmelding, geen halve lijst', async () => {
    bff.routes[LIJST] = ok(lijst([{ ...offerte, soort: 'brief' }]));
    window.history.replaceState({}, '', '/meldingen/M-1/documenten');
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain('De documenten konden niet worden opgehaald');
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('toevoegen', () => {
  it('stuurt soort, herkomst, omschrijving en de inhoud als base64, met de CSRF-header; daarna in de lijst', async () => {
    let lichaam: unknown;
    bff.routes[TOEVOEGEN] = (init) => {
      lichaam = JSON.parse(String(init?.body));
      return { status: 201, lichaam: fotoVanDeConsulent };
    };
    await open();

    vulIn({ bestand: pdf(8), soort: 'Overig', herkomst: 'Consulent', omschrijving: fotoVanDeConsulent.onderwerp });
    voegToe();

    expect(await status()).toContain(
      'Het document "Synthetisch: foto van de drempel bij de achterdeur" is toegevoegd. De inwoner ziet het pas als je het vrijgeeft.',
    );
    expect(lichaam).toEqual({
      soort: 'overig',
      herkomst: 'consulent',
      onderwerp: 'Synthetisch: foto van de drempel bij de achterdeur',
      inhoud: btoa('%PDF-   '),
      inzending: expect.stringMatching(/^[0-9a-f-]{36}$/) as unknown,
    });
    const post = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(post?.headers.get('x-werkplek')).toBe('1');
    expect(post?.headers.get('content-type')).toBe('application/json');
    expect(cellen(rijen().at(-1) as HTMLElement).slice(0, 6)).toEqual([
      'Synthetisch: foto van de drempel bij de achterdeur',
      'Overig',
      'Consulent',
      '16 november 2026',
      'PNG, 1\u00a0kB',
      'nee',
    ]);
    // De focus naar de link van het nieuwe document: de knop was uit tijdens het versturen.
    await waitFor(() =>
      expect(document.activeElement).toBe(
        within(tabel()).getByRole('link', { name: 'Synthetisch: foto van de drempel bij de achterdeur' }),
      ),
    );
    // De lijst niet opnieuw opgehaald: dat zou elk document nog eens in de audit zetten.
    expect(bff.verzoeken.filter((v) => v.pad === '/api/meldingen/M-1/documenten' && v.methode === 'GET')).toHaveLength(
      1,
    );
    // Het formulier is weer leeg.
    expect((screen.getByLabelText('Omschrijving van het document') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Bestand') as HTMLInputElement).value).toBe('');
  });

  it('waarschuwt bij vertrek zolang er een bestand of omschrijving staat; na het toevoegen niet meer (AUD-021)', async () => {
    const vraagt = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    bff.routes[TOEVOEGEN] = () => ({ status: 500 });
    await open();
    expect(vraagt()).toBe(false);

    vulIn({ bestand: pdf() });
    expect(vraagt()).toBe(true);
    fireEvent.change(screen.getByLabelText('Bestand'), { target: { files: [] } });
    expect(vraagt()).toBe(false);

    vulIn({ omschrijving: 'offerte' });
    expect(vraagt()).toBe(true);
    vulIn({ bestand: pdf(), soort: 'Overig', herkomst: 'Consulent' });
    voegToe();
    await screen.findByRole('alert');
    expect(vraagt()).toBe(true);

    bff.routes[TOEVOEGEN] = () => ({ status: 201, lichaam: fotoVanDeConsulent });
    voegToe();
    expect(await status()).toContain('is toegevoegd');
    expect(vraagt()).toBe(false);
  });

  it('twee keer klikken terwijl het antwoord uitblijft: één verzoek (AUD-026)', async () => {
    bff.routes[TOEVOEGEN] = () => ({ status: 201, lichaam: fotoVanDeConsulent });
    await open();

    vulIn({ bestand: pdf(), soort: 'Overig', herkomst: 'Consulent', omschrijving: 'foto' });
    voegToe();
    fireEvent.click(screen.getByRole('button', { name: /^(Document toevoegen|Bezig met toevoegen…)$/ }));

    expect(await status()).toContain('is toegevoegd');
    expect(bff.verzoeken.filter((v) => v.methode === 'POST')).toHaveLength(1);
  });

  // ADR-0046: de API herkent dezelfde inzending aan de sleutel.
  let sleutels: unknown[] = [];
  beforeEach(() => {
    sleutels = [];
  });
  /** Een antwoord op toevoegen dat de sleutel uit de body onthoudt. */
  const onthoud =
    (antwoord: ReturnType<Route>): Route =>
    (init) => {
      sleutels.push((JSON.parse(String(init?.body)) as { inzending?: unknown }).inzending);
      return antwoord;
    };

  it('opnieuw na een onzeker antwoord: dezelfde sleutel en één rij; het volgende document krijgt een nieuwe', async () => {
    let gevraagd = 0;
    bff.routes[LIJST] = () => ({
      status: 200,
      lichaam: lijst(gevraagd++ === 0 ? [offerte] : [offerte, fotoVanDeConsulent]),
    });
    bff.routes[TOEVOEGEN] = onthoud({ status: 504 });
    await open();
    vulIn({ bestand: pdf(), soort: 'Overig', herkomst: 'Consulent', omschrijving: 'foto' });
    voegToe();
    await screen.findByRole('alert');
    await waitFor(() => expect(rijen()).toHaveLength(2));

    bff.routes[TOEVOEGEN] = onthoud({ status: 201, lichaam: fotoVanDeConsulent });
    voegToe();
    expect(await status()).toContain('is toegevoegd');
    expect(rijen()).toHaveLength(2);

    vulIn({ bestand: pdf(), soort: 'Overig', herkomst: 'Consulent', omschrijving: 'nog een foto' });
    voegToe();
    await waitFor(() => expect(sleutels).toHaveLength(3));
    const [eerste, tweede, nieuw] = sleutels;
    expect(eerste).toMatch(/^[0-9a-f-]{36}$/);
    expect(tweede).toBe(eerste);
    expect(nieuw).not.toBe(eerste);
  });

  it('na een wijziging was het eerste document al toegevoegd (409): dat staat er, met de lijst opnieuw; nog een keer voegt het nieuwe toe', async () => {
    let gevraagd = 0;
    bff.routes[LIJST] = () => ({ status: 200, lichaam: lijst(gevraagd++ === 0 ? [] : [offerte]) });
    bff.routes[TOEVOEGEN] = onthoud({ status: 409, lichaam: { reden: 'al ontvangen' } });
    await open();
    vulIn({ bestand: pdf(), soort: 'Overig', herkomst: 'Consulent', omschrijving: 'foto' });
    voegToe();

    const melding = (await screen.findByRole('alert')).textContent;
    expect(melding).toContain('Je vorige document was al toegevoegd en staat in de lijst');
    expect(melding).toContain('Dit document is nog niet toegevoegd');
    await waitFor(() => expect(rijen()).toHaveLength(1));
    expect((screen.getByLabelText('Omschrijving van het document') as HTMLInputElement).value).toBe('foto');
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Document toevoegen' })),
    );

    bff.routes[TOEVOEGEN] = onthoud({ status: 201, lichaam: fotoVanDeConsulent });
    voegToe();
    expect(await status()).toContain('is toegevoegd');
    expect(rijen()).toHaveLength(2);
    const [eerste, tweede] = sleutels;
    expect(tweede).not.toBe(eerste);
  });

  it('de omschrijving zonder spaties eromheen', async () => {
    let lichaam: { onderwerp?: string } = {};
    bff.routes[TOEVOEGEN] = (init) => {
      lichaam = JSON.parse(String(init?.body)) as { onderwerp?: string };
      return { status: 201, lichaam: fotoVanDeConsulent };
    };
    await open();

    vulIn({ bestand: pdf(), soort: 'Offerte', herkomst: 'Inwoner', omschrijving: '  offerte  ' });
    voegToe();

    await screen.findByText(/is toegevoegd/);
    expect(lichaam.onderwerp).toBe('offerte');
  });

  it('niets ingevuld: per veld wat er ontbreekt, de focus op het eerste veld en geen verzoek', async () => {
    await open();

    voegToe();

    expect((await screen.findByRole('alert')).textContent).toContain('Het document is niet toegevoegd');
    expect(foutBij(screen.getByLabelText('Bestand'))).toBe('Kies een bestand.');
    expect(foutBij(screen.getByRole('group', { name: 'Soort' }))).toBe('Kies de soort.');
    expect(foutBij(screen.getByRole('group', { name: 'Herkomst' }))).toBe('Kies de herkomst.');
    expect(foutBij(screen.getByLabelText('Omschrijving van het document'))).toBe('Vul een omschrijving in.');
    expect(screen.getByLabelText('Bestand').getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(screen.getByLabelText('Bestand'));
    expect(bff.verzoeken.some((v) => v.methode === 'POST')).toBe(false);
  });

  it('te groot of een ander type: het scherm zegt het vooraf, zonder verzoek', async () => {
    await open();

    vulIn({ bestand: pdf(5 * 1024 * 1024 + 1), soort: 'Offerte', herkomst: 'Inwoner', omschrijving: 'offerte' });
    voegToe();
    expect(foutBij(await screen.findByLabelText('Bestand'))).toBe('Het bestand is groter dan 5 MB.');

    vulIn({ bestand: pdf(10, 'text/plain') });
    voegToe();
    await waitFor(() => expect(foutBij(screen.getByLabelText('Bestand'))).toBe('Alleen PDF, JPEG of PNG.'));

    vulIn({ bestand: pdf(0) });
    voegToe();
    await waitFor(() => expect(foutBij(screen.getByLabelText('Bestand'))).toBe('Het bestand is leeg.'));
    expect(bff.verzoeken.some((v) => v.methode === 'POST')).toBe(false);
  });

  it('een omschrijving van meer dan 200 tekens: het scherm zegt het vooraf', async () => {
    await open();

    vulIn({ bestand: pdf(), soort: 'Offerte', herkomst: 'Inwoner', omschrijving: 'x'.repeat(201) });
    voegToe();

    await waitFor(() =>
      expect(foutBij(screen.getByLabelText('Omschrijving van het document'))).toBe(
        'De omschrijving is langer dan 200 tekens.',
      ),
    );
    expect(document.activeElement).toBe(screen.getByLabelText('Omschrijving van het document'));
  });

  it('zonder type van de browser: de API beslist', async () => {
    bff.routes[TOEVOEGEN] = () => ({ status: 201, lichaam: fotoVanDeConsulent });
    await open();

    vulIn({ bestand: pdf(8, ''), soort: 'Overig', herkomst: 'Consulent', omschrijving: 'foto' });
    voegToe();

    expect(await screen.findByText(/is toegevoegd/)).toBeDefined();
  });

  it.each([
    ['alleen PDF, JPEG of PNG', 'Bestand', 'De inhoud van dit bestand is geen PDF, JPEG of PNG.'],
    ['het document is groter dan 5 MB', 'Bestand', 'Het bestand is groter dan 5 MB.'],
    ['het document is leeg', 'Bestand', 'Het bestand is leeg.'],
    ['onderwerp te lang', 'Omschrijving van het document', 'De omschrijving is langer dan 200 tekens.'],
    ['onderwerp ontbreekt', 'Omschrijving van het document', 'Vul een omschrijving in.'],
  ])('de API weigert (422, "%s"): het scherm noemt de eis bij het veld', async (fout, veld, tekst) => {
    bff.routes[TOEVOEGEN] = () => ({ status: 422, lichaam: { message: `Ongeldige invoer: ${fout}`, reden: fout } });
    await open();

    vulIn({ bestand: pdf(), soort: 'Offerte', herkomst: 'Inwoner', omschrijving: 'offerte' });
    voegToe();

    expect((await screen.findByRole('alert')).textContent).toContain('Het document is niet toegevoegd');
    expect(foutBij(screen.getByLabelText(veld))).toBe(tekst);
    // Wat er was ingevuld, blijft staan.
    expect((screen.getByLabelText('Omschrijving van het document') as HTMLInputElement).value).toBe('offerte');
  });

  it.each([
    ['onbekende soort', 'Soort', 'Kies een soort uit de lijst.'],
    ['onbekende herkomst', 'Herkomst', 'Kies een herkomst uit de lijst.'],
  ])('de API weigert (422, "%s"): bij de groep', async (fout, groep, tekst) => {
    bff.routes[TOEVOEGEN] = () => ({ status: 422, lichaam: { message: `Ongeldige invoer: ${fout}`, reden: fout } });
    await open();

    vulIn({ bestand: pdf(), soort: 'Offerte', herkomst: 'Inwoner', omschrijving: 'offerte' });
    voegToe();

    await screen.findByRole('alert');
    expect(foutBij(screen.getByRole('group', { name: groep }))).toBe(tekst);
  });

  it('de API weigert met een eis die het scherm niet kent: een algemene melding', async () => {
    bff.routes[TOEVOEGEN] = () => ({ status: 422, lichaam: { message: 'iets anders' } });
    await open();

    vulIn({ bestand: pdf(), soort: 'Offerte', herkomst: 'Inwoner', omschrijving: 'offerte' });
    voegToe();

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Het document is niet toegevoegd: het voldoet niet aan de eisen.',
    );
  });

  it('te groot voor de BFF (413): bij het bestand', async () => {
    bff.routes[TOEVOEGEN] = () => ({ status: 413 });
    await open();

    vulIn({ bestand: pdf(), soort: 'Offerte', herkomst: 'Inwoner', omschrijving: 'offerte' });
    voegToe();

    await screen.findByRole('alert');
    expect(foutBij(screen.getByLabelText('Bestand'))).toBe('Het bestand is te groot om te versturen: hoogstens 5 MB.');
  });

  it('even bezet (503 met Retry-After): opnieuw proberen na zoveel seconden, niets toegevoegd', async () => {
    bff.routes[TOEVOEGEN] = () => ({ status: 503, headers: { 'Retry-After': '2' } });
    await open();

    vulIn({ bestand: pdf(), soort: 'Offerte', herkomst: 'Inwoner', omschrijving: 'offerte' });
    voegToe();

    expect((await screen.findByRole('alert')).textContent).toBe(
      'De melding is even bezet. Het document is niet toegevoegd; probeer het over 2 seconden opnieuw.',
    );
    expect(rijen()).toHaveLength(3);
    expect((screen.getByLabelText('Omschrijving van het document') as HTMLInputElement).value).toBe('offerte');
  });

  it('niet meer aan jou toegewezen (404): niet gevonden, zonder lijst en formulier', async () => {
    bff.routes[TOEVOEGEN] = () => ({ status: 404 });
    await open();

    vulIn({ bestand: pdf(), soort: 'Offerte', herkomst: 'Inwoner', omschrijving: 'offerte' });
    voegToe();

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Deze melding is niet gevonden of niet aan jou toegewezen.',
    );
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Document toevoegen' })).toBeNull();
  });

  it('een andere fout van de API (500): niet toegevoegd, de invoer blijft staan, de focus op de knop', async () => {
    bff.routes[TOEVOEGEN] = () => ({ status: 500 });
    await open();

    vulIn({ bestand: pdf(), soort: 'Offerte', herkomst: 'Inwoner', omschrijving: 'offerte' });
    voegToe();

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Het document is niet toegevoegd. Probeer het opnieuw.',
    );
    expect((screen.getByLabelText('Omschrijving van het document') as HTMLInputElement).value).toBe('offerte');
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Document toevoegen' })),
    );
  });

  // Review PR #241, M1: na een timeout van de BFF kan de API het document wel hebben toegevoegd.
  it.each<[string, Route]>([
    ['een timeout van de BFF (504)', () => ({ status: 504 })],
    ['de BFF bereikt de API niet goed (502)', () => ({ status: 502 })],
    [
      'de verbinding valt weg',
      () => {
        throw new TypeError('Failed to fetch');
      },
    ],
    ['een geslaagd antwoord dat niet te lezen is', () => ({ status: 201, lichaam: { id: 'DOC-9' } })],
  ])('%s: niet zeker of het is toegevoegd, en de lijst opnieuw', async (_, route) => {
    let gevraagd = 0;
    bff.routes[LIJST] = () => {
      gevraagd++;
      return { status: 200, lichaam: lijst(gevraagd === 1 ? [offerte] : [offerte, fotoVanDeConsulent]) };
    };
    bff.routes[TOEVOEGEN] = route;
    await open();

    vulIn({ bestand: pdf(), soort: 'Overig', herkomst: 'Consulent', omschrijving: 'foto' });
    voegToe();

    const melding = (await screen.findByRole('alert')).textContent;
    expect(melding).toContain('Het is niet zeker of het document is toegevoegd');
    expect(melding).toContain('kijk daar eerst voordat je het opnieuw probeert');
    expect(melding).not.toContain('niet toegevoegd');
    await waitFor(() => expect(rijen()).toHaveLength(2));
    expect(gevraagd).toBe(2);
    expect(screen.queryByRole('status')?.textContent).toBe('');
    // De invoer blijft staan: als het er niet bij staat, kan de consulent het zo opnieuw proberen.
    expect((screen.getByLabelText('Omschrijving van het document') as HTMLInputElement).value).toBe('foto');
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Document toevoegen' })),
    );
  });
});

describe('vrijgeven', () => {
  const vrijgegeven: Document = { ...offerte, zichtbaarVoorDeInwoner: 'ja' };

  it('eerst een bevestiging in het scherm; annuleren doet niets', async () => {
    await open();

    fireEvent.click(screen.getByRole('button', { name: 'Vrijgeven: Synthetisch: offerte traplift' }));

    const bevestiging = screen.getByRole('region', { name: 'Vrijgeven aan de inwoner' });
    expect(bevestiging.textContent).toContain('Synthetisch: offerte traplift');
    expect(bevestiging.textContent).toContain('Vrijgeven kan niet worden teruggedraaid.');
    expect(document.activeElement).toBe(within(bevestiging).getByRole('heading'));

    fireEvent.click(within(bevestiging).getByRole('button', { name: 'Annuleren' }));

    expect(screen.queryByRole('region', { name: 'Vrijgeven aan de inwoner' })).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Vrijgeven: Synthetisch: offerte traplift' }),
    );
    expect(bff.verzoeken.some((v) => v.methode === 'POST')).toBe(false);
  });

  it('bevestigen is één aanroep met de CSRF-header; daarna ziet de inwoner het, zonder knop', async () => {
    bff.routes[vrijgeven('DOC-1')] = ok(vrijgegeven);
    await open();

    fireEvent.click(screen.getByRole('button', { name: 'Vrijgeven: Synthetisch: offerte traplift' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ja, vrijgeven' }));

    expect(await status()).toContain('Het document "Synthetisch: offerte traplift" is vrijgegeven aan de inwoner.');
    const posts = bff.verzoeken.filter((v) => v.methode === 'POST');
    expect(posts.map((v) => v.pad)).toEqual(['/api/meldingen/M-1/documenten/DOC-1/vrijgeven']);
    expect(posts[0]?.headers.get('x-werkplek')).toBe('1');
    expect(cellen(rijen()[0] as HTMLElement)[5]).toBe('ja');
    expect(screen.queryByRole('button', { name: 'Vrijgeven: Synthetisch: offerte traplift' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Vrijgeven aan de inwoner' })).toBeNull();
    // De knop is weg: de focus naar de link van het document, niet naar het begin van de pagina (M2).
    await waitFor(() =>
      expect(document.activeElement).toBe(within(tabel()).getByRole('link', { name: 'Synthetisch: offerte traplift' })),
    );
  });

  it('al vrijgegeven (409): dat zegt het scherm, en het laadt de lijst opnieuw', async () => {
    let gevraagd = 0;
    bff.routes[LIJST] = () => {
      gevraagd++;
      return { status: 200, lichaam: lijst(gevraagd === 1 ? [offerte] : [vrijgegeven]) };
    };
    bff.routes[vrijgeven('DOC-1')] = () => ({ status: 409, lichaam: { message: 'Het document is al vrijgegeven' } });
    await open();

    fireEvent.click(screen.getByRole('button', { name: 'Vrijgeven: Synthetisch: offerte traplift' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ja, vrijgeven' }));

    expect(await status()).toContain('Het document "Synthetisch: offerte traplift" was al vrijgegeven aan de inwoner.');
    await waitFor(() => expect(cellen(rijen()[0] as HTMLElement)[5]).toBe('ja'));
    expect(gevraagd).toBe(2);
    expect(screen.queryByRole('alert')).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(within(tabel()).getByRole('link', { name: 'Synthetisch: offerte traplift' })),
    );
  });

  it('even bezet (503): opnieuw proberen, de inwoner ziet het nog niet', async () => {
    bff.routes[vrijgeven('DOC-1')] = () => ({ status: 503, headers: { 'Retry-After': '2' } });
    await open();

    fireEvent.click(screen.getByRole('button', { name: 'Vrijgeven: Synthetisch: offerte traplift' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ja, vrijgeven' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'De melding is even bezet. Het document is niet vrijgegeven; probeer het over 2 seconden opnieuw.',
    );
    expect(cellen(rijen()[0] as HTMLElement)[5]).toBe('nee');
    // Opnieuw proberen kan meteen: de focus terug op de knop van het document (M2).
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Vrijgeven: Synthetisch: offerte traplift' }),
      ),
    );
  });

  it('bezet zonder Retry-After: zo opnieuw', async () => {
    bff.routes[vrijgeven('DOC-1')] = () => ({ status: 503 });
    await open();

    fireEvent.click(screen.getByRole('button', { name: 'Vrijgeven: Synthetisch: offerte traplift' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ja, vrijgeven' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'De melding is even bezet. Het document is niet vrijgegeven; probeer het zo opnieuw.',
    );
  });

  it('niet meer aan jou toegewezen (404): niet gevonden', async () => {
    bff.routes[vrijgeven('DOC-1')] = () => ({ status: 404 });
    await open();

    fireEvent.click(screen.getByRole('button', { name: 'Vrijgeven: Synthetisch: offerte traplift' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ja, vrijgeven' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Deze melding is niet gevonden of niet aan jou toegewezen.',
    );
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('een andere fout: een foutmelding, de lijst blijft', async () => {
    bff.routes[vrijgeven('DOC-1')] = () => ({ status: 500 });
    await open();

    fireEvent.click(screen.getByRole('button', { name: 'Vrijgeven: Synthetisch: offerte traplift' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ja, vrijgeven' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Het document is niet vrijgegeven. Probeer het opnieuw.',
    );
    expect(rijen()).toHaveLength(3);
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Vrijgeven: Synthetisch: offerte traplift' }),
      ),
    );
  });

  // Review PR #241, M1: na een timeout kan de inwoner het document al zien. Juist dan geen "niet vrijgegeven".
  it.each<[string, Route]>([
    ['een timeout van de BFF (504)', () => ({ status: 504 })],
    ['de BFF bereikt de API niet goed (502)', () => ({ status: 502 })],
    [
      'de verbinding valt weg',
      () => {
        throw new TypeError('Failed to fetch');
      },
    ],
  ])('%s: niet zeker of het is vrijgegeven, en de lijst opnieuw', async (_, route) => {
    let gevraagd = 0;
    bff.routes[LIJST] = () => {
      gevraagd++;
      return { status: 200, lichaam: lijst(gevraagd === 1 ? [offerte] : [vrijgegeven]) };
    };
    bff.routes[vrijgeven('DOC-1')] = route;
    await open();

    fireEvent.click(screen.getByRole('button', { name: 'Vrijgeven: Synthetisch: offerte traplift' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ja, vrijgeven' }));

    const melding = (await screen.findByRole('alert')).textContent;
    expect(melding).toContain('Het is niet zeker of het document "Synthetisch: offerte traplift" is vrijgegeven');
    expect(melding).not.toContain('niet vrijgegeven');
    await waitFor(() => expect(cellen(rijen()[0] as HTMLElement)[5]).toBe('ja'));
    expect(gevraagd).toBe(2);
    await waitFor(() =>
      expect(document.activeElement).toBe(within(tabel()).getByRole('link', { name: 'Synthetisch: offerte traplift' })),
    );
  });
});

describe('vanuit de zaak', () => {
  it('de zaak heeft een link naar de documenten, met de peildatum', async () => {
    const { meldingInBehandeling } = await import('./voorbeelden/melding');
    bff.routes['GET /api/meldingen/M-1'] = ok(meldingInBehandeling);
    window.history.replaceState({}, '', '/meldingen/M-1?peildatum=2026-11-16');
    render(<App />);

    const blok = await screen.findByRole('navigation', { name: 'Onderdelen van de zaak' });
    expect(within(blok).getByRole('link', { name: 'Documenten' }).getAttribute('href')).toBe(
      '/meldingen/M-1/documenten?peildatum=2026-11-16',
    );
    // De zaak vraagt de documenten niet op: de lijst schrijft een auditregel per document.
    expect(bff.verzoeken.some((v) => v.pad.includes('/documenten'))).toBe(false);
  });
});

// R-034 van archief (docs/context/archief/regels.md; B-052 par. 1.5): de documenten volgen de zaak.
describe('bewaren en vernietigen bij de documenten (R-034)', () => {
  const waarde = (begrip: string): string | null | undefined =>
    screen.getAllByRole('term').find((t) => t.textContent === begrip)?.nextElementSibling?.textContent;

  it('de categorie, de grondslag en de vroegste dag van de zaak, één keer voor alle documenten (GC-177)', async () => {
    bff.routes[LIJST] = ok(lijst([offerteMetBewaring, { ...medischAdvies, bewaring: offerteMetBewaring.bewaring }]));
    await open();

    expect(screen.getByText('Bewaren en vernietigen: de documenten volgen de zaak.')).toBeDefined();
    expect(waarde('Categorie')).toBe('8.1.1 Wmo-voorziening verstrekt');
    expect(waarde('Grondslag')).toBe('Wmo 2015 art. 5.3.4');
    expect(waarde('Vroegste dag van vernietigen')).toBe('15 februari 2042');
    expect(screen.getAllByText('8.1.1 Wmo-voorziening verstrekt')).toHaveLength(1);
  });

  it('bij een zaak die nog loopt: geen categorie, geen dag (GC-176)', async () => {
    bff.routes[LIJST] = ok(lijst([offerteZonderCategorie]));
    await open();

    expect(screen.getByText(/^Bewaren en vernietigen: geen categorie\./)).toBeDefined();
    expect(screen.queryByText('Vroegste dag van vernietigen')).toBeNull();
  });

  it('na het vrijgeven van het enige document blijft de bewaring staan (het antwoord heeft het veld niet)', async () => {
    bff.routes[LIJST] = ok(lijst([offerteMetBewaring]));
    bff.routes[vrijgeven('DOC-1')] = ok({ ...offerte, zichtbaarVoorDeInwoner: 'ja' });
    await open();

    fireEvent.click(screen.getByRole('button', { name: 'Vrijgeven: Synthetisch: offerte traplift' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ja, vrijgeven' }));

    expect(await status()).toContain('is vrijgegeven aan de inwoner.');
    expect(waarde('Categorie')).toBe('8.1.1 Wmo-voorziening verstrekt');
    expect(waarde('Vroegste dag van vernietigen')).toBe('15 februari 2042');
  });

  it('zonder het veld in het antwoord staat er niets over bewaren', async () => {
    await open();

    expect(screen.queryByText(/Bewaren en vernietigen/)).toBeNull();
  });
});
