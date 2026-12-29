import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import type { Signaalgevolgen, Signaalgrens } from './bff/signaalgrenzen';
import { celtekst } from './test/celtekst';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { beheerder, teamleider } from './voorbeelden/ik';
import { signaalgrenzen, signaalgrenzenNogNiets } from './voorbeelden/signaalgrenzen';

// De signaalgrenzen op `/beheer/inrichting/signaalgrenzen` (R-077, ADR-0052). Vóór het opslaan staat er hoeveel zaken er op "Let op" zouden staan; de API
// toetst alles en weigert met een vaste reden, ook als een collega eerder was.

const bff = gebruikNepBff();
const PAD = '/api/beheer/inrichting/signaalgrenzen';
const ONDERZOEK = `${PAD}/wmo-onderzoek`;

const open = () => {
  window.history.replaceState({}, '', '/beheer/inrichting/signaalgrenzen');
  render(<App />);
};
const kaart = (naam: string) => screen.findByRole('region', { name: naam });
const formulier = (titel = 'Onderzoek bij de Wmo') => within(screen.getByRole('form', { name: `${titel} wijzigen` }));
const dag = () => formulier().getByLabelText<HTMLInputElement>('Gaat in op', { exact: false, selector: 'input' });
const dagen = () => formulier().getByRole<HTMLSelectElement>('combobox', { name: '“Let op” bij' });
const klik = (naam: string) => fireEvent.click(screen.getByRole('button', { name: naam }));
const nakijken = () => fireEvent.click(formulier().getByRole('button', { name: 'Wijziging nakijken' }));
const posts = (pad: string) => bff.verzoeken.filter((v) => v.methode === 'POST' && v.pad === pad).map((v) => v.body);
const geweigerd =
  (status: 409 | 422, reden: string): Route =>
  () => ({ status, lichaam: { message: reden, error: 'Geweigerd', statusCode: status, reden } });
const rijen = (naam: string) =>
  within(screen.getByRole('table', { name: naam }))
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell').map(celtekst));

const kijkNa = async (aantal = '14', ingangsdag = '2026-12-15') => {
  await kaart('Onderzoek bij de Wmo');
  fireEvent.change(dagen(), { target: { value: aantal } });
  fireEvent.change(dag(), { target: { value: ingangsdag } });
  nakijken();
};
const vraag = () => screen.findByRole('region', { name: /“Let op” bij .*\?$/ });
const metOnderzoek = (stand: Partial<Signaalgrens>) => {
  bff.routes[`GET ${PAD}`] = ok({
    signaalgrenzen: signaalgrenzen.signaalgrenzen.map((g) => (g.termijn === 'wmo-onderzoek' ? { ...g, ...stand } : g)),
  });
};
const metGevolgen = (gevolgen: Signaalgevolgen) => {
  bff.routes[`POST ${ONDERZOEK}/gevolgen`] = ok(gevolgen);
};

beforeEach(() => {
  bff.ingelogd(beheerder);
  bff.routes[`GET ${PAD}`] = ok(signaalgrenzen);
  metGevolgen({ lopend: 12, letOpNu: 6, letOpStraks: 3 });
});

describe('de signaalgrenzen', () => {
  it('de kop, de weg terug, het doel, en per termijn wat er nu geldt', async () => {
    open();
    expect(await screen.findByRole('heading', { level: 1, name: 'Signaalgrenzen' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Terug naar de inrichting' }).getAttribute('href')).toBe(
      '/beheer/inrichting',
    );
    expect(screen.getByRole('link', { name: 'Inrichting' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Doel: inrichting beheren.', { exact: false })).toBeTruthy();
    for (const [titel, nu] of [
      ['Onderzoek bij de Wmo', 21],
      ['Beslissen bij de Wmo', 5],
      ['Beslissen bij Jeugd', 14],
      ['Beslissen bij Inkomen', 14],
    ] as const) {
      expect((await kaart(titel)).textContent).toContain(`Nu “Let op” bij ${nu} dagen of minder.`);
    }
  });

  it('per termijn zijn alleen de aantallen te kiezen die mogen, met het aantal van nu vooraf', async () => {
    open();
    await kaart('Beslissen bij de Wmo');
    const keuzes = formulier('Beslissen bij de Wmo').getByRole<HTMLSelectElement>('combobox');
    expect(keuzes.value).toBe('5');
    expect([...keuzes.options].map((o) => o.value)).toEqual(['', '3', '4', '5', '6', '7', '8', '9', '10']);
    expect(dagen().value).toBe('21');
    expect([dagen().options[1]?.value, [...dagen().options].at(-1)?.value]).toEqual(['7', '28']);
  });

  it('wat gepland staat, en wat er veranderde: van alle termijnen samen, de laatste eerst', async () => {
    open();
    await kaart('Laatste wijzigingen');
    expect(rijen('Gepland voor het onderzoek bij de Wmo').map((r) => r.slice(0, 2))).toEqual([
      ['1 januari 2027', '10 dagen of minder'],
    ]);
    expect(rijen('Laatste wijzigingen')).toEqual([
      [
        'Onderzoek bij de Wmo',
        '“Let op” bij 10 dagen of minder',
        '1 januari 2027',
        '13 november 2026 om 15:20',
        'Bram Synthetisch',
      ],
      [
        'Beslissen bij Jeugd',
        'Geplande wijziging ingetrokken',
        '1 december 2026',
        '12 november 2026 om 15:15',
        '1a2b3c4d-0000-4000-8000-000000000022',
      ],
      [
        'Beslissen bij Jeugd',
        '“Let op” bij 21 dagen of minder',
        '1 december 2026',
        '12 november 2026 om 14:30',
        '1a2b3c4d-0000-4000-8000-000000000022',
      ],
      [
        'Onderzoek bij de Wmo',
        '“Let op” bij 21 dagen of minder',
        '10 november 2026',
        '10 november 2026 om 09:30',
        'Technisch beheer, buiten de werkplek om',
      ],
    ]);
    expect(screen.queryByText(/Oudere staan hier niet/)).toBeNull();
  });

  it('zijn er oudere wijzigingen, dan staat dat er', async () => {
    metOnderzoek({ meer: true });
    open();
    expect(
      await screen.findByText('Per termijn staan hier de laatste 2 wijzigingen. Oudere staan hier niet.'),
    ).toBeTruthy();
  });

  it('een gemeente met alleen de Wmo, die nog niets koos', async () => {
    bff.routes[`GET ${PAD}`] = ok(signaalgrenzenNogNiets);
    open();
    expect((await kaart('Laatste wijzigingen')).textContent).toContain('Er is nog niets vastgelegd.');
    expect(screen.getAllByRole('form')).toHaveLength(2);
    expect(screen.queryByRole('table')).toBeNull();
  });

  it.each([
    [403, 'Alleen een beheerder kan de signaalgrenzen beheren.'],
    [500, 'De signaalgrenzen konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.'],
  ])('een %s: %s, zonder formulier', async (status, tekst) => {
    bff.routes[`GET ${PAD}`] = () => ({ status });
    open();
    expect((await screen.findByRole('alert')).textContent).toBe(tekst);
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('een teamleider: geen scherm, en de werkplek vraagt de API niets', async () => {
    bff.ingelogd(teamleider);
    open();
    expect(await screen.findByText('Dit scherm is er niet voor jouw rol.')).toBeTruthy();
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/beheer'))).toEqual([]);
  });
});

describe('een signaalgrens wijzigen', () => {
  it('eerst hoeveel zaken er op "Let op" zouden staan, daarna pas opslaan, met de versie van het scherm', async () => {
    bff.routes[`POST ${ONDERZOEK}`] = ok({});
    open();
    await kijkNa();
    const tekst = (await vraag()).textContent;
    expect(tekst).toContain('Onderzoek bij de Wmo: “Let op” bij 14 dagen of minder vanaf 15 december 2026?');
    expect(tekst).toContain('Tot die dag is het 21 dagen of minder.');
    expect(tekst).toContain('Op 1 januari 2027 gaat daarna in wat er al gepland staat.');
    expect(tekst).toContain(
      'Er lopen nu 12 meldingen met deze termijn. Daarvan op “Let op”: nu 6, met de nieuwe grens 3.',
    );
    expect(posts(`${ONDERZOEK}/gevolgen`)).toEqual([{ dagen: 14, ingangsdag: '2026-12-15' }]);
    expect(posts(ONDERZOEK)).toEqual([]);

    klik('Ja, wijzigen');
    expect(
      await screen.findByText(
        'Vastgelegd: vanaf 15 december 2026 staat het onderzoek bij de Wmo op “Let op” bij 14 dagen of minder.',
      ),
    ).toBeTruthy();
    expect(posts(ONDERZOEK)).toEqual([{ dagen: 14, ingangsdag: '2026-12-15', versie: 5 }]);
    expect(bff.verzoeken.filter((v) => v.methode === 'GET' && v.pad === PAD)).toHaveLength(2);
    expect(dag().value).toBe('');
  });

  it.each<[string, Signaalgevolgen, string]>([
    ['er loopt niets', { lopend: 0, letOpNu: 0, letOpStraks: 0 }, 'Er loopt nu geen melding met deze termijn.'],
    [
      'er loopt er een',
      { lopend: 1, letOpNu: 1, letOpStraks: 0 },
      'Er loopt nu 1 melding met deze termijn. Daarvan op “Let op”: nu 1, met de nieuwe grens 0.',
    ],
  ])('%s', async (_wat, gevolgen, tekst) => {
    metGevolgen(gevolgen);
    open();
    await kijkNa();
    expect((await vraag()).textContent).toContain(tekst);
  });

  it('op een dag waar al iets gepland staat: dat vervalt', async () => {
    open();
    await kijkNa('21', '2027-01-01');
    const tekst = (await vraag()).textContent;
    expect(tekst).toContain('Het blijft 21 dagen of minder. Wat er al voor deze dag gepland staat, vervalt.');
  });

  it('zonder aantal of dag: er gaat niets naar de API, en de focus gaat naar wat ontbreekt', async () => {
    open();
    await kijkNa('', '');
    expect(await formulier().findByText('Kies een aantal dagen.')).toBeTruthy();
    expect(formulier().getByText('Vul een bestaande dag in.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(dagen()));
    // De andere formulieren zeggen niets.
    expect(screen.getAllByText('Vul een bestaande dag in.')).toHaveLength(1);
    fireEvent.change(dagen(), { target: { value: '14' } });
    nakijken();
    await waitFor(() => expect(document.activeElement).toBe(dag()));
    expect(bff.verzoeken.filter((v) => v.methode === 'POST')).toEqual([]);
  });

  it.each([
    ['dag in het verleden', 'Kies vandaag of een latere dag.', dag],
    ['niets veranderd', 'Dit is al wat er op die dag geldt.', dagen],
    ['dagen buiten de grenzen', 'Kies een aantal dagen uit de lijst.', dagen],
  ])('bij het nakijken geweigerd met "%s": in woorden bij het veld', async (reden, tekst, veld) => {
    bff.routes[`POST ${ONDERZOEK}/gevolgen`] = geweigerd(422, reden);
    open();
    await kijkNa();
    expect((await screen.findByRole('alert')).textContent).toBe(`Er is niets veranderd. ${tekst}`);
    await waitFor(() => expect(document.activeElement).toBe(veld()));
    expect(posts(ONDERZOEK)).toEqual([]);
  });

  it('was een collega eerder (409), dan staat de nieuwe stand er, met de melding en zonder open vraag', async () => {
    bff.routes[`POST ${ONDERZOEK}`] = geweigerd(409, 'intussen gewijzigd');
    open();
    await kijkNa();
    await vraag();
    metOnderzoek({ nu: 7, gepland: [], versie: 6 });
    klik('Ja, wijzigen');
    expect((await screen.findByRole('alert')).textContent).toContain('Een collega wijzigde dit intussen.');
    expect((await kaart('Onderzoek bij de Wmo')).textContent).toContain('Nu “Let op” bij 7 dagen of minder.');
    expect(screen.queryByRole('button', { name: 'Ja, wijzigen' })).toBeNull();
    // De invoer blijft staan, en de volgende poging stuurt de nieuwe versie mee.
    expect([dagen().value, dag().value]).toEqual(['14', '2026-12-15']);
    bff.routes[`POST ${ONDERZOEK}`] = ok({});
    nakijken();
    await vraag();
    klik('Ja, wijzigen');
    await screen.findByText(/^Vastgelegd:/);
    expect(posts(ONDERZOEK).at(-1)).toEqual({ dagen: 14, ingangsdag: '2026-12-15', versie: 6 });
  });

  it('annuleren wijzigt niets, en een ander aantal sluit de vraag', async () => {
    open();
    await kijkNa();
    await vraag();
    klik('Annuleren');
    await waitFor(() => expect(document.activeElement).toBe(dagen()));
    nakijken();
    await vraag();
    fireEvent.change(dagen(), { target: { value: '15' } });
    expect(screen.queryByRole('button', { name: 'Ja, wijzigen' })).toBeNull();
    expect(posts(ONDERZOEK)).toEqual([]);
  });
});

describe('een geplande grens intrekken', () => {
  const KNOP = 'Wijziging voor het onderzoek bij de Wmo op 1 januari 2027 intrekken';

  it('na de vraag, met de dag en de versie in het verzoek', async () => {
    bff.routes[`POST ${ONDERZOEK}/intrekken`] = ok({});
    open();
    await kaart('Onderzoek bij de Wmo');
    klik(KNOP);
    expect(await screen.findByRole('region', { name: `${KNOP}?` })).toBeTruthy();
    metOnderzoek({ gepland: [] });
    klik('Ja, intrekken');
    expect(
      await screen.findByText('De wijziging voor het onderzoek bij de Wmo op 1 januari 2027 gaat niet door.'),
    ).toBeTruthy();
    expect(posts(`${ONDERZOEK}/intrekken`)).toEqual([{ ingangsdag: '2027-01-01', versie: 5 }]);
    expect(screen.queryByRole('table', { name: /^Gepland/ })).toBeNull();
  });

  it('trok een collega haar al in (409), dan staat dat er, ook al is de lijst nu leeg', async () => {
    bff.routes[`POST ${ONDERZOEK}/intrekken`] = geweigerd(409, 'intussen gewijzigd');
    open();
    await kaart('Onderzoek bij de Wmo');
    klik(KNOP);
    metOnderzoek({ gepland: [], versie: 6 });
    klik('Ja, intrekken');
    expect((await screen.findByRole('alert')).textContent).toContain('Een collega wijzigde dit intussen.');
    expect(screen.queryByRole('button', { name: 'Ja, intrekken' })).toBeNull();
  });
});
