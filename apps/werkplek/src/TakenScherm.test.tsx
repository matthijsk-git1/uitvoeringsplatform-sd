import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { celtekst } from './test/celtekst';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { teamleider } from './voorbeelden/ik';
import { geenTaken, takenMetRetourbericht, takenNietVerzonden, takenVanElkeSoort } from './voorbeelden/taken';
import { verhuisd } from './voorbeelden/vergelijking';

// Mijn taken (W7) op `/taken`, in elke toestand.

const bff = gebruikNepBff();

function open(zoek = ''): void {
  window.history.replaceState({}, '', `/taken${zoek}`);
  render(<App />);
}

/** Per rij de tekst van elke cel. */
async function rijen(): Promise<string[][]> {
  const tabel = await screen.findByRole('table', { name: /^Mijn taken/ });
  return within(tabel)
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell').map(celtekst));
}

beforeEach(() => {
  bff.ingelogd();
  bff.routes['GET /api/taken'] = ok(takenVanElkeSoort);
});

describe('mijn taken (ingelogd als consulent)', () => {
  it('elke taak met soort, melding, aanleiding en sinds, in de volgorde van de API', async () => {
    open();

    const gevonden = await rijen();
    expect(screen.getByRole('heading', { level: 1, name: 'Mijn taken' })).toBeDefined();
    expect(gevonden).toEqual([
      [
        'Overdracht',
        '2026-000001',
        'De teamleider heeft deze melding aan jou gegeven. De vorige consulent was Daan Vermeer.',
        '12 november 2026 om 10:15',
        'Afhandelen',
      ],
      [
        'Mogelijke dubbele persoon',
        '2026-000003',
        'Een persoon zonder BSN bij deze melding lijkt op een persoon die de gemeente al kent.',
        '13 november 2026 om 15:30',
        'Beoordelen',
      ],
      [
        'Correctieverzoek',
        '2026-000001',
        'De inwoner vraagt een correctie op het verslag.',
        '16 november 2026 om 09:05',
        'Bekijk correctieverzoek',
      ],
    ]);
  });

  it('de melding is een link naar de zaak; een correctieverzoek naar het verzoek op het verslag; de peildatum gaat mee', async () => {
    open('?peildatum=2026-11-16');

    await rijen();
    const links = within(screen.getByRole('table', { name: /^Mijn taken/ })).getAllByRole('link');
    expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['2026-000001', '/meldingen/M-1?peildatum=2026-11-16'],
      ['2026-000003', '/meldingen/M-3?peildatum=2026-11-16'],
      ['2026-000001', '/meldingen/M-1?peildatum=2026-11-16'],
      ['Bekijk correctieverzoek', '/meldingen/M-1/verslag?peildatum=2026-11-16#correctieverzoek-CV-1'],
    ]);
  });

  it('twee taken bij één melding houden elk hun eigen actie, ook na afhandelen', async () => {
    open();
    const overdracht = await screen.findByRole('button', { name: /^Overdracht van melding 2026-000001/ });
    const verzoek = screen.getByRole('link', { name: 'Bekijk correctieverzoek bij melding 2026-000001' });
    expect(verzoek.closest('tr')).not.toBe(overdracht.closest('tr'));
    expect(bff.verzoeken.some((v) => v.methode === 'POST')).toBe(false);

    bff.routes['POST /api/meldingen/M-1/taken/T-1/afhandelen'] = ok({ taak: 'T-1', status: 'afgehandeld' });
    bff.routes['GET /api/taken'] = ok({ taken: takenVanElkeSoort.taken.slice(1) });
    overdracht.focus();
    fireEvent.click(overdracht);
    await waitFor(() => expect(overdracht.isConnected).toBe(false));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('status')));
    expect(verzoek.isConnected).toBe(true);
    expect(screen.getAllByRole('link', { name: '2026-000001' })).toHaveLength(1);
  });

  it('vanaf de zaak krijgt precies de gekozen taak focus, zonder handeling of extra raadpleging', async () => {
    bff.routes['GET /api/taken'] = ok({
      taken: [...takenVanElkeSoort.taken, ...takenNietVerzonden.taken.map((t) => ({ ...t, id: 'T/6' }))],
    });
    open('?peildatum=2026-11-27#taak-T%2F6');
    const knop = await screen.findByRole('button', { name: /^Taak afhandelen bij melding 2026-000004/ });
    await waitFor(() => expect(document.activeElement?.closest('tr')).toBe(knop.closest('tr')));
    expect(document.activeElement?.textContent).toBe('Retourbericht');
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).map((v) => v.pad)).toEqual(['/api/taken']);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('na herverdeling toont een oude taaklink alleen de actuele lijst en een neutraal bericht', async () => {
    open('#taak-niet-meer-in-de-lijst');
    await rijen();
    expect(screen.getByRole('status').textContent).toContain('Deze taak staat niet meer in Mijn taken.');
    expect(screen.queryByText(/niet-meer-in-de-lijst/)).toBeNull();
    expect(bff.verzoeken.some((v) => v.methode === 'POST')).toBe(false);
  });

  it('één verzoek naar de API; de kop toont Mijn taken als huidig scherm, en de doelbalk het doel onderzoek', async () => {
    open();

    await rijen();
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).map((v) => v.pad)).toEqual(['/api/taken']);
    const kop = within(screen.getByRole('banner'));
    expect(kop.getByRole('link', { name: 'Mijn taken' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Doel: onderzoek.')).toBeDefined();
    expect(screen.getByText(/Elke melding in de lijst telt als een raadpleging/)).toBeDefined();
    expect(screen.getByText(/een overdracht afhandelen of een mogelijke dubbele persoon beoordelen ook/)).toBeDefined();
  });

  it('geen open taken: een zin, geen tabel', async () => {
    bff.routes['GET /api/taken'] = ok(geenTaken);
    open();

    expect(
      await screen.findByText('Er zijn geen open taken bij de meldingen die aan jou zijn toegewezen.'),
    ).toBeDefined();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('de API geeft een fout: een melding met role alert, geen tabel', async () => {
    bff.routes['GET /api/taken'] = () => ({ status: 500 });
    open();

    expect((await screen.findByRole('alert')).textContent).toContain('De taken konden niet worden opgehaald.');
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('van wie een overdracht komt (R-010, AUD-067)', () => {
  it.each([
    [null, 'De teamleider heeft deze melding aan jou toegewezen. Er was nog geen consulent.'],
    [
      { naam: null },
      'De teamleider heeft deze melding aan jou gegeven. De naam van de vorige consulent is niet bekend.',
    ],
  ])('vorige consulent %j: %s', async (vorigeConsulent, tekst) => {
    bff.routes['GET /api/taken'] = ok({
      taken: takenVanElkeSoort.taken.map((t) => ({ ...t, vorigeConsulent })),
    });
    open();
    expect((await rijen())[0]?.[2]).toBe(tekst);
  });
});

describe('een overdracht afhandelen (besluit 6)', () => {
  const KNOP = 'Overdracht van melding 2026-000001 van 12 november 2026 om 10:15 afhandelen';

  it('alleen een overdracht heeft de knop', async () => {
    open();

    await rijen();
    expect(screen.getAllByRole('button', { name: /afhandelen$/ }).map((b) => b.getAttribute('aria-label'))).toEqual([
      KNOP,
    ]);
  });

  it('afhandelen: POST met de CSRF-header, daarna de lijst opnieuw en een bevestiging in de statusregio', async () => {
    let afgehandeld = false;
    bff.routes['POST /api/meldingen/M-1/taken/T-1/afhandelen'] = () => {
      afgehandeld = true;
      return { status: 200, lichaam: { taak: 'T-1', status: 'afgehandeld' } };
    };
    bff.routes['GET /api/taken'] = () =>
      ok(afgehandeld ? { taken: takenVanElkeSoort.taken.slice(1) } : takenVanElkeSoort)();
    open();

    fireEvent.click(await screen.findByRole('button', { name: KNOP }));

    expect(
      (await screen.findByText('De overdracht van melding 2026-000001 is afgehandeld.')).closest('[role="status"]'),
    ).not.toBeNull();
    await waitFor(() => expect(screen.queryByRole('button', { name: KNOP })).toBeNull());
    const post = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(post?.pad).toBe('/api/meldingen/M-1/taken/T-1/afhandelen');
    expect(post?.headers.get('x-werkplek')).toBe('1');
    expect(bff.verzoeken.filter((v) => v.pad === '/api/taken')).toHaveLength(2);
  });

  it.each([
    [404, {}, 'Melding 2026-000001 is niet (meer) aan jou toegewezen. De overdracht is niet afgehandeld.'],
    [409, {}, 'De overdracht van melding 2026-000001 was al afgehandeld.'],
    [503, { 'retry-after': '2' }, 'Melding 2026-000001 is even bezet. Probeer het over 2 seconden opnieuw.'],
    [500, {}, 'Afhandelen van de overdracht van melding 2026-000001 is niet gelukt. Probeer het opnieuw.'],
  ])('de API antwoordt %i: een zin in de statusregio, de lijst opnieuw', async (status, headers, zin) => {
    bff.routes['POST /api/meldingen/M-1/taken/T-1/afhandelen'] = () => ({ status, headers });
    open();

    fireEvent.click(await screen.findByRole('button', { name: KNOP }));

    expect(await screen.findByText(zin)).toBeDefined();
    await waitFor(() => expect(bff.verzoeken.filter((v) => v.pad === '/api/taken')).toHaveLength(2));
  });
});

describe('een mogelijke dubbele persoon beoordelen (R-006, AUD-076)', () => {
  const PAD = '/api/meldingen/M-3/taken/T-2';

  async function openBeoordelen() {
    open();
    const knop = await screen.findByRole('button', {
      name: 'Mogelijke dubbele persoon bij melding 2026-000003 beoordelen',
    });
    fireEvent.click(knop);
    return knop;
  }

  beforeEach(() => {
    bff.routes[`GET ${PAD}/vergelijking`] = ok(verhuisd);
  });

  it('pas na Beoordelen vraagt het scherm de vergelijking op; er staat alleen wat gelijk is en wat niet', async () => {
    open();
    await rijen();
    expect(bff.verzoeken.some((v) => v.pad.includes('/vergelijking'))).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /^Mogelijke dubbele persoon bij melding 2026-000003/ }));

    expect((await screen.findByText('Voornamen:', { exact: false })).textContent).toBe('Voornamen: gelijk');
    expect(screen.getByText('Postcode:', { exact: false }).textContent).toBe('Postcode: verschilt');
    expect(screen.getByText('Huisnummer:', { exact: false }).textContent).toBe('Huisnummer: niet te vergelijken');
    expect(screen.getByText(/Twee personen samenvoegen kan nog niet/)).toBeDefined();
    expect(bff.verzoeken.filter((v) => v.pad.includes('/vergelijking'))).toHaveLength(1);
  });

  it('met een reden: één aanroep, de lijst opnieuw en een zin; de taak is weg', async () => {
    let lichaam: unknown;
    bff.routes[`POST ${PAD}/geen-dubbele`] = (init) => {
      lichaam = JSON.parse(String(init?.body));
      return { status: 200, lichaam: { taak: 'T-2', status: 'afgehandeld' } };
    };
    await openBeoordelen();
    fireEvent.click(await screen.findByRole('radio', { name: 'De gegevens verschillen' }));
    bff.routes['GET /api/taken'] = ok({ taken: takenVanElkeSoort.taken.filter((t) => t.id !== 'T-2') });
    fireEvent.click(screen.getByRole('button', { name: 'Het is iemand anders' }));

    expect(
      await screen.findByText(
        'Vastgelegd: de persoon bij melding 2026-000003 is iemand anders. De taak is afgehandeld.',
      ),
    ).toBeDefined();
    expect(lichaam).toEqual({ reden: 'gegevens verschillen' });
    expect(screen.queryByText('Mogelijke dubbele persoon')).toBeNull();
  });

  it.each([
    ['reden ontbreekt', 'Kies waarom het iemand anders is.'],
    ['gegevens verschillen niet', 'Er is geen gegeven dat verschilt. Stel eerst de identiteit vast.'],
  ])('422 %s: de fout staat bij de keuze, met de focus erop, en het formulier blijft open', async (reden, zin) => {
    bff.routes[`POST ${PAD}/geen-dubbele`] = () => ({ status: 422, lichaam: { reden } });
    await openBeoordelen();
    fireEvent.click(await screen.findByRole('button', { name: 'Het is iemand anders' }));

    const fout = await screen.findByText(zin);
    expect(screen.getByRole('group', { name: 'Waarom is het iemand anders?' }).getAttribute('aria-describedby')).toBe(
      fout.id,
    );
    await waitFor(() => expect(document.activeElement?.getAttribute('type')).toBe('radio'));
  });

  it.each([
    [404, 'Melding 2026-000003 is niet (meer) aan jou toegewezen. De taak is niet afgehandeld.'],
    [409, 'De taak bij melding 2026-000003 was al afgehandeld.'],
  ])('%i bij het vergelijken: het blok sluit, de lijst komt opnieuw en er staat waarom', async (status, zin) => {
    bff.routes[`GET ${PAD}/vergelijking`] = () => ({ status });
    await openBeoordelen();

    expect(await screen.findByText(zin)).toBeDefined();
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull();
  });

  it('een storing bij het vergelijken: een fout, en geen knop om vast te leggen', async () => {
    bff.routes[`GET ${PAD}/vergelijking`] = () => ({ status: 500 });
    await openBeoordelen();

    expect((await screen.findByRole('alert')).textContent).toContain('De vergelijking kon niet worden opgehaald.');
    expect(screen.queryByRole('button', { name: 'Het is iemand anders' })).toBeNull();
  });

  it('even bezet: de keuze blijft staan, met na hoeveel seconden opnieuw', async () => {
    bff.routes[`POST ${PAD}/geen-dubbele`] = () => ({ status: 503, headers: { 'retry-after': '5' } });
    await openBeoordelen();
    const keuze = await screen.findByRole('radio', { name: 'De identiteit is vastgesteld, en het is iemand anders' });
    fireEvent.click(keuze);
    fireEvent.click(screen.getByRole('button', { name: 'Het is iemand anders' }));

    expect((await screen.findByRole('alert')).textContent).toContain('over 5 seconden opnieuw');
    expect((keuze as HTMLInputElement).checked).toBe(true);
  });

  it('annuleren sluit het blok zonder iets vast te leggen, met de focus terug op de knop', async () => {
    const knop = await openBeoordelen();
    fireEvent.click(await screen.findByRole('button', { name: 'Annuleren' }));

    expect(document.activeElement).toBe(knop);
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull();
    expect(bff.verzoeken.some((v) => v.methode === 'POST')).toBe(false);
  });
});

describe('mijn taken: de taak retourbericht (R-032, R-033)', () => {
  const OPNIEUW = 'Toewijzing van melding 2026-000001 opnieuw versturen naar de aanbieder';
  const ROUTE = 'POST /api/meldingen/M-1/taken/T-4/opnieuw-versturen';

  beforeEach(() => {
    bff.routes['GET /api/taken'] = ok(takenMetRetourbericht);
  });

  it('de aanleiding in woorden: afgekeurd met de retourcode, of uitgebleven; elk met de knop Opnieuw versturen', async () => {
    open();

    const gevonden = await rijen();
    expect(gevonden.map((r) => [r[0], r[1], r[2]])).toEqual([
      ['Retourbericht', '2026-000001', 'De aanbieder keurde de toewijzing af (retourcode 0001).'],
      ['Retourbericht', '2026-000003', 'De aanbieder reageerde niet binnen drie werkdagen op de toewijzing.'],
    ]);
    expect(screen.getAllByRole('button', { name: /opnieuw versturen naar de aanbieder$/ })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /afhandelen$/ })).toBeNull();
  });

  it('opnieuw versturen: POST met de CSRF-header, daarna de lijst opnieuw en een bevestiging in de statusregio', async () => {
    let verstuurd = false;
    bff.routes[ROUTE] = () => {
      verstuurd = true;
      return { status: 200, lichaam: { taak: 'T-4', status: 'afgehandeld', opnieuwVerstuurd: true } };
    };
    bff.routes['GET /api/taken'] = () =>
      ok(verstuurd ? { taken: takenMetRetourbericht.taken.slice(1) } : takenMetRetourbericht)();
    open();

    fireEvent.click(await screen.findByRole('button', { name: OPNIEUW }));

    expect(
      (
        await screen.findByText(
          'De toewijzing van melding 2026-000001 wordt opnieuw naar de aanbieder verstuurd. De taak is afgehandeld.',
        )
      ).closest('[role="status"]'),
    ).not.toBeNull();
    await waitFor(() => expect(screen.queryByRole('button', { name: OPNIEUW })).toBeNull());
    const post = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(post?.pad).toBe('/api/meldingen/M-1/taken/T-4/opnieuw-versturen');
    expect(post?.headers.get('x-werkplek')).toBe('1');
  });

  it.each([
    [
      200,
      { taak: 'T-4', status: 'afgehandeld', opnieuwVerstuurd: false },
      'De aanbieder keurde de toewijzing van melding 2026-000001 intussen goed. Er is niets opnieuw verstuurd; de taak is afgehandeld.',
    ],
    [409, { reden: 'taak al afgehandeld' }, 'De toewijzing van melding 2026-000001 was al opnieuw verstuurd.'],
    [
      409,
      { reden: 'al een bericht onderweg' },
      'Voor melding 2026-000001 is al een nieuw bericht naar de aanbieder onderweg. Er is niets verstuurd.',
    ],
    [
      422,
      { reden: 'cliënt zonder BSN' },
      'De cliënt van melding 2026-000001 heeft geen BSN. De toewijzing is niet verstuurd.',
    ],
    [
      422,
      { reden: 'cliënt niet in de BRP' },
      'De BRP kent de cliënt van melding 2026-000001 niet. De toewijzing is niet verstuurd.',
    ],
    [
      422,
      { reden: 'bericht niet geldig' },
      'De gegevens van de cliënt van melding 2026-000001 passen niet in het bericht aan de aanbieder. De toewijzing is niet verstuurd. Neem contact op met beheer.',
    ],
    [404, {}, 'Melding 2026-000001 is niet (meer) aan jou toegewezen. Er is niets verstuurd.'],
    [500, {}, 'Opnieuw versturen van de toewijzing van melding 2026-000001 is niet gelukt. Probeer het opnieuw.'],
  ])('de API antwoordt %i %j: een zin in de statusregio, de lijst opnieuw', async (status, lichaam, zin) => {
    bff.routes[ROUTE] = () => ({ status, lichaam });
    open();

    fireEvent.click(await screen.findByRole('button', { name: OPNIEUW }));

    expect(await screen.findByText(zin)).toBeDefined();
    await waitFor(() => expect(bff.verzoeken.filter((v) => v.pad === '/api/taken')).toHaveLength(2));
  });

  it('tijdens versturen en vernieuwen start geen tweede actie en blijft verplaatste focus staan', async () => {
    bff.routes[ROUTE] = () => ({ status: 503 });
    open();
    const knop = await screen.findByRole('button', { name: OPNIEUW });
    const link = screen.getByRole('link', { name: '2026-000003' });
    knop.focus();
    fireEvent.click(knop);
    fireEvent.click(knop);
    fireEvent.click(screen.getByRole('button', { name: /^Toewijzing van melding 2026-000003/ }));
    link.focus();
    await screen.findByText(/Melding 2026-000001 is even bezet/);
    expect(bff.verzoeken.filter((v) => v.methode === 'POST')).toHaveLength(1);
    expect(document.activeElement).toBe(link);
  });

  it('even bezet (503): na hoeveel seconden het opnieuw kan', async () => {
    bff.routes[ROUTE] = () => ({ status: 503, headers: { 'retry-after': '2' } });
    open();

    fireEvent.click(await screen.findByRole('button', { name: OPNIEUW }));

    expect(
      await screen.findByText('Melding 2026-000001 is even bezet. Probeer het over 2 seconden opnieuw.'),
    ).toBeDefined();
  });
});

describe('mijn taken: een taak retourbericht afhandelen zonder opnieuw te versturen (R-033)', () => {
  const NIET = 'Niet opnieuw versturen: taak bij melding 2026-000001 afhandelen met een reden';
  const ROUTE = 'POST /api/meldingen/M-1/taken/T-4/niet-opnieuw-versturen';
  const REDEN = 'Synthetische reden: de zorg is anders geregeld.';

  beforeEach(() => {
    bff.routes['GET /api/taken'] = ok(takenMetRetourbericht);
  });

  async function openFormulier(): Promise<HTMLElement> {
    open();
    fireEvent.click(await screen.findByRole('button', { name: NIET }));
    return screen.findByRole('textbox', { name: 'Reden' });
  }

  it('de knop opent een formulier direct onder de taak, met de focus in het veld Reden; Annuleren sluit het zonder verzoek', async () => {
    const veld = await openFormulier();

    expect(
      screen.getByRole('heading', {
        level: 3,
        name: 'Taak bij melding 2026-000001 afhandelen zonder opnieuw te versturen',
      }),
    ).toBeDefined();
    const knop = screen.getByRole('button', { name: NIET });
    expect(veld.closest('tr')?.previousElementSibling).toBe(knop.closest('tr'));
    expect(document.activeElement).toBe(veld);
    expect(veld.getAttribute('aria-describedby')).toBe('niet-opnieuw-versturen-reden-uitleg');

    fireEvent.click(screen.getByRole('button', { name: 'Annuleren' }));
    expect(document.activeElement).toBe(knop);

    expect(screen.queryByRole('textbox', { name: 'Reden' })).toBeNull();
    expect(bff.verzoeken.filter((v) => v.methode === 'POST')).toEqual([]);
  });

  it('een andere taak kan de ingevulde reden niet overnemen of wissen', async () => {
    const veld = await openFormulier();
    fireEvent.change(veld, { target: { value: REDEN } });
    fireEvent.click(screen.getByRole('button', { name: /^Niet opnieuw versturen: taak bij melding 2026-000003/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Toewijzing van melding 2026-000001/ }));
    expect(screen.getByRole('heading', { name: /^Taak bij melding 2026-000001/ })).toBeDefined();
    expect(screen.getByDisplayValue(REDEN)).toBe(veld);
    expect(bff.verzoeken.some((v) => v.methode === 'POST')).toBe(false);
  });

  it.each([200, 403])('na 503 verdwijnt het formulier als de taak bij herladen ontbreekt (%i)', async (status) => {
    bff.routes[ROUTE] = () => ({ status: 503 });
    const veld = await openFormulier();
    bff.routes['GET /api/taken'] = () => ({ status, lichaam: { taken: takenMetRetourbericht.taken.slice(1) } });
    fireEvent.change(veld, { target: { value: REDEN } });
    fireEvent.click(screen.getByRole('button', { name: 'Taak afhandelen' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: NIET })).toBeNull());
    expect(screen.queryByRole('textbox', { name: 'Reden' })).toBeNull();
    if (status === 200)
      expect(
        screen.getByRole('button', { name: /^Toewijzing van melding 2026-000003/ }).getAttribute('aria-disabled'),
      ).not.toBe('true');
  });

  it('met een reden: POST met de reden en de CSRF-header, daarna de lijst opnieuw, het formulier dicht en een bevestiging in de statusregio', async () => {
    let afgehandeld = false;
    bff.routes[ROUTE] = () => {
      afgehandeld = true;
      return { status: 200, lichaam: { taak: 'T-4', status: 'afgehandeld', opnieuwVerstuurd: false } };
    };
    bff.routes['GET /api/taken'] = () =>
      ok(afgehandeld ? { taken: takenMetRetourbericht.taken.slice(1) } : takenMetRetourbericht)();
    const veld = await openFormulier();

    fireEvent.change(veld, { target: { value: REDEN } });
    fireEvent.click(screen.getByRole('button', { name: 'Taak afhandelen' }));

    expect(
      (
        await screen.findByText('De taak bij melding 2026-000001 is afgehandeld. Er is niets opnieuw verstuurd.')
      ).closest('[role="status"]'),
    ).not.toBeNull();
    await waitFor(() => expect(screen.queryByRole('button', { name: NIET })).toBeNull());
    expect(screen.queryByRole('textbox', { name: 'Reden' })).toBeNull();
    const post = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(post?.pad).toBe('/api/meldingen/M-1/taken/T-4/niet-opnieuw-versturen');
    expect(post?.headers.get('x-werkplek')).toBe('1');
    expect(post?.body).toEqual({ reden: REDEN });
  });

  it.each([
    ['zonder reden', '   ', 'Vul een reden in.'],
    ['met een te lange reden', 'a'.repeat(501), 'De reden is te lang: hoogstens 500 tekens.'],
  ])('%s: de fout bij het veld, geen verzoek', async (_naam, waarde, fout) => {
    const veld = await openFormulier();

    fireEvent.change(veld, { target: { value: waarde } });
    fireEvent.click(screen.getByRole('button', { name: 'Taak afhandelen' }));

    expect(await screen.findByText(fout)).toBeDefined();
    expect(veld.getAttribute('aria-invalid')).toBe('true');
    expect(veld.getAttribute('aria-describedby')).toContain('niet-opnieuw-versturen-reden-fout');
    expect(bff.verzoeken.filter((v) => v.methode === 'POST')).toEqual([]);
  });

  it('de API weigert de reden (422): de fout bij het veld, het formulier blijft open met de reden', async () => {
    bff.routes[ROUTE] = () => ({ status: 422, lichaam: { reden: 'reden ontbreekt' } });
    const veld = await openFormulier();

    fireEvent.change(veld, { target: { value: REDEN } });
    fireEvent.click(screen.getByRole('button', { name: 'Taak afhandelen' }));

    expect(await screen.findByText('Vul een reden in.')).toBeDefined();
    expect((screen.getByRole('textbox', { name: 'Reden' }) as HTMLTextAreaElement).value).toBe(REDEN);
  });

  it.each([
    [409, { reden: 'taak al afgehandeld' }, 'De taak bij melding 2026-000001 was al afgehandeld.'],
    [404, {}, 'Melding 2026-000001 is niet (meer) aan jou toegewezen. De taak is niet afgehandeld.'],
  ])(
    'de API antwoordt %i %j: een zin in de statusregio, het formulier dicht, de lijst opnieuw',
    async (status, lichaam, zin) => {
      bff.routes[ROUTE] = () => ({ status, lichaam });
      const veld = await openFormulier();

      fireEvent.change(veld, { target: { value: REDEN } });
      fireEvent.click(screen.getByRole('button', { name: 'Taak afhandelen' }));

      expect(await screen.findByText(zin)).toBeDefined();
      await waitFor(() => expect(bff.verzoeken.filter((v) => v.pad === '/api/taken')).toHaveLength(2));
      expect(screen.queryByRole('textbox', { name: 'Reden' })).toBeNull();
    },
  );

  it('een fout (500): opnieuw proberen, met de reden nog in het formulier (AUD-021)', async () => {
    bff.routes[ROUTE] = () => ({ status: 500 });
    const veld = await openFormulier();

    fireEvent.change(veld, { target: { value: REDEN } });
    fireEvent.click(screen.getByRole('button', { name: 'Taak afhandelen' }));

    expect(
      await screen.findByText('Afhandelen van de taak bij melding 2026-000001 is niet gelukt. Probeer het opnieuw.'),
    ).toBeDefined();
    await waitFor(() => expect(bff.verzoeken.filter((v) => v.pad === '/api/taken')).toHaveLength(2));
    expect((screen.getByRole('textbox', { name: 'Reden' }) as HTMLTextAreaElement).value).toBe(REDEN);
  });

  it('een storing, ook bij het ophalen van de lijst: de reden en de lijst blijven staan (AUD-021)', async () => {
    const weg: Route = () => {
      throw new TypeError('Failed to fetch');
    };
    bff.routes[ROUTE] = weg;
    const veld = await openFormulier();
    bff.routes['GET /api/taken'] = weg;

    fireEvent.change(veld, { target: { value: REDEN } });
    fireEvent.click(screen.getByRole('button', { name: 'Taak afhandelen' }));

    expect(
      await screen.findByText(
        'Afhandelen van de taak bij melding 2026-000001 is niet gelukt. Probeer het opnieuw. De lijst kon ook niet worden vernieuwd.',
      ),
    ).toBeDefined();
    expect((screen.getByRole('textbox', { name: 'Reden' }) as HTMLTextAreaElement).value).toBe(REDEN);
    expect(screen.getByRole('button', { name: 'Taak afhandelen' }).getAttribute('aria-disabled')).not.toBe('true');
  });

  it('de sessie is verlopen (401): geen taken en geen reden meer in beeld', async () => {
    bff.routes[ROUTE] = () => ({ status: 401 });
    const veld = await openFormulier();
    bff.routes['GET /api/taken'] = () => ({ status: 401 });

    fireEvent.change(veld, { target: { value: REDEN } });
    fireEvent.click(screen.getByRole('button', { name: 'Taak afhandelen' }));

    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Reden' })).toBeNull());
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('waarschuwt bij vertrek zolang er een reden staat, tot annuleren of afhandelen (AUD-021)', async () => {
    const vraagt = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    const veld = await openFormulier();
    expect(vraagt()).toBe(false);
    fireEvent.change(veld, { target: { value: REDEN } });
    expect(vraagt()).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Annuleren' }));
    expect(vraagt()).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: NIET }));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Reden' }), { target: { value: REDEN } });
    bff.routes[ROUTE] = ok({ taak: 'T-4', status: 'afgehandeld', opnieuwVerstuurd: false });
    fireEvent.click(screen.getByRole('button', { name: 'Taak afhandelen' }));
    await screen.findByText('De taak bij melding 2026-000001 is afgehandeld. Er is niets opnieuw verstuurd.');
    expect(vraagt()).toBe(false);
  });

  it('even bezet (503): na hoeveel seconden het opnieuw kan; het formulier blijft open met de reden', async () => {
    bff.routes[ROUTE] = () => ({ status: 503, headers: { 'retry-after': '2' } });
    const veld = await openFormulier();

    fireEvent.change(veld, { target: { value: REDEN } });
    fireEvent.click(screen.getByRole('button', { name: 'Taak afhandelen' }));

    expect(
      await screen.findByText('Melding 2026-000001 is even bezet. Probeer het over 2 seconden opnieuw.'),
    ).toBeDefined();
    await waitFor(() => expect(bff.verzoeken.filter((v) => v.pad === '/api/taken')).toHaveLength(2));
    expect((screen.getByRole('textbox', { name: 'Reden' }) as HTMLTextAreaElement).value).toBe(REDEN);
  });

  it('een taak niet verzonden: de aanleiding in gewone taal, geen knop Opnieuw versturen, wel afhandelen met een reden (R-032)', async () => {
    bff.routes['GET /api/taken'] = ok(takenNietVerzonden);
    bff.routes['POST /api/meldingen/M-4/taken/T-6/niet-opnieuw-versturen'] = ok({
      taak: 'T-6',
      status: 'afgehandeld',
      opnieuwVerstuurd: false,
    });
    open();

    const [rij] = await rijen();
    expect(rij?.join(' | ')).toContain(
      'De toewijzing is na drie werkdagen nog niet bij de aanbieder aangekomen: het versturen mislukt steeds. Het systeem blijft het proberen.',
    );
    expect(screen.queryByRole('button', { name: /opnieuw versturen naar de aanbieder/ })).toBeNull();

    fireEvent.click(
      screen.getByRole('button', { name: 'Taak afhandelen bij melding 2026-000004, de toewijzing is niet verzonden' }),
    );
    expect(screen.queryByText(/De aanbieder krijgt geen nieuw bericht/)).toBeNull();
    expect(
      screen.getByText('Je handelt alleen de taak af. Het systeem blijft proberen de toewijzing te versturen.'),
    ).toBeDefined();
    fireEvent.change(await screen.findByRole('textbox', { name: /Reden/ }), {
      target: { value: 'De zorg loopt via een andere aanbieder.' },
    });
    bff.routes['GET /api/taken'] = ok(geenTaken);
    fireEvent.click(screen.getByRole('button', { name: 'Taak afhandelen' }));

    await waitFor(() => {
      const verzoek = bff.verzoeken.find((v) => v.methode === 'POST');
      expect(verzoek?.pad).toBe('/api/meldingen/M-4/taken/T-6/niet-opnieuw-versturen');
      expect(verzoek?.body).toEqual({ reden: 'De zorg loopt via een andere aanbieder.' });
    });
  });

  it.each(['niet verzonden', 'uitgebleven'] as const)(
    'een open taak %s waarvan het bericht intussen is afgekeurd: dat staat er, en opnieuw versturen kan (AUD-023)',
    async (aanleiding) => {
      const [taak] = takenNietVerzonden.taken;
      bff.routes['GET /api/taken'] = ok({
        taken: [{ ...taak, retourbericht: { aanleiding, retourcodes: ['0001'] } }],
      });
      open();

      const [rij] = await rijen();
      expect(rij?.join(' | ')).toContain('De aanbieder keurde de toewijzing af (retourcode 0001).');
      expect(rij?.join(' | ')).not.toContain('het versturen mislukt steeds');
      expect(
        screen.getByRole('button', { name: 'Toewijzing van melding 2026-000004 opnieuw versturen naar de aanbieder' }),
      ).toBeDefined();
    },
  );
});

describe('mijn taken zonder rol consulent', () => {
  it('een teamleider: geen link in de kop en het scherm vraagt niets aan de API', async () => {
    bff.ingelogd(teamleider);
    open();

    expect(await screen.findByRole('banner')).toBeDefined();
    expect(within(screen.getByRole('banner')).queryByRole('link', { name: 'Mijn taken' })).toBeNull();
    expect(bff.verzoeken.some((v) => v.pad === '/api/taken')).toBe(false);
  });
});

it('een vastgestelde beschikking die nog op de post moet: een taak met de weg naar de brief, zonder afhandelknop (R-030)', async () => {
  bff.routes['GET /api/taken'] = ok({
    taken: [
      {
        id: 'versturen-1',
        soort: 'besluit versturen',
        melding: 'M-1',
        zaaknummer: '2026-000001',
        correctieverzoek: null,
        vorigeConsulent: null,
        sinds: '2027-02-15T09:00:00.000Z',
      },
    ],
  });
  open();
  expect(
    (await screen.findByRole('link', { name: 'Bekijk besluit bij melding 2026-000001' })).getAttribute('href'),
  ).toBe('/meldingen/M-1/besluit');
  expect(screen.getByText('Besluit versturen')).toBeDefined();
  expect(screen.getByText(/^De beschikking is vastgesteld\. Druk de brief af/)).toBeDefined();
  expect(screen.queryByRole('button', { name: /afhandelen/i })).toBeNull();
});

it('een besluit dat opnieuw moet worden aangeboden: waarom, en de weg naar het besluit, zonder afhandelknop (R-028)', async () => {
  bff.routes['GET /api/taken'] = ok({
    taken: [
      {
        id: 'opnieuw-1',
        soort: 'besluit opnieuw aanbieden',
        melding: 'M-1',
        zaaknummer: '2026-000001',
        correctieverzoek: null,
        vorigeConsulent: null,
        sinds: '2027-02-15T09:00:00.000Z',
      },
    ],
  });
  open();
  expect(
    (await screen.findByRole('link', { name: 'Bekijk besluit bij melding 2026-000001' })).getAttribute('href'),
  ).toBe('/meldingen/M-1/besluit');
  expect(screen.getByText('Besluit opnieuw aanbieden')).toBeDefined();
  expect(
    screen.getByText(/^Na het aanbieden is er iets veranderd, zoals wie er ondertekent, het product of een aanvulling/),
  ).toBeDefined();
  expect(screen.queryByRole('button', { name: /afhandelen/i })).toBeNull();
});

it('AUD-020: een teruggestuurd besluit leidt naar het besluit zonder losse afhandelknop', async () => {
  bff.routes['GET /api/taken'] = ok({
    taken: [
      {
        id: 'terug-1',
        soort: 'besluit teruggestuurd',
        melding: 'M-1',
        zaaknummer: '2026-000001',
        correctieverzoek: null,
        vorigeConsulent: null,
        sinds: '2027-02-09T09:00:00.000Z',
      },
    ],
  });
  open('?peildatum=2027-02-09');
  expect((await screen.findByRole('link', { name: /Bekijk besluit/ })).getAttribute('href')).toBe(
    '/meldingen/M-1/besluit?peildatum=2027-02-09',
  );
  expect(screen.getByText('Besluit teruggestuurd')).toBeDefined();
  expect(screen.queryByRole('button', { name: /afhandelen/i })).toBeNull();
  expect(bff.verzoeken.some((v) => v.pad.includes('beschikking'))).toBe(false);
});
