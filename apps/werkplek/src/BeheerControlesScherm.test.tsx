import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import type { Controle, Controlestand } from './bff/controles';
import { celtekst } from './test/celtekst';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { controles, controlesAllesAan } from './voorbeelden/controles';
import { beheerder, teamleider } from './voorbeelden/ik';

// De controles op `/beheer/inrichting/controles` (R-078, ADR-0052). De beheerder zet er alleen een aan, en ziet vooraf hoeveel besluiten er vervallen; de
// API toetst alles en weigert met een vaste reden, ook als een collega eerder was.

const bff = gebruikNepBff();
const PAD = '/api/beheer/inrichting/controles';
const TOETS = `${PAD}/toets`;

const open = () => {
  window.history.replaceState({}, '', '/beheer/inrichting/controles');
  render(<App />);
};
const kaart = (naam: string) => screen.findByRole('region', { name: naam });
const formulier = (titel = 'Toets bij de Wmo') => within(screen.getByRole('form', { name: `${titel} aanzetten` }));
const dag = () => formulier().getByLabelText<HTMLInputElement>('Gaat aan op', { exact: false, selector: 'input' });
const klik = (naam: string) => fireEvent.click(screen.getByRole('button', { name: naam }));
const nakijken = (titel?: string) =>
  fireEvent.click(formulier(titel).getByRole('button', { name: 'Wijziging nakijken' }));
const posts = (pad: string) => bff.verzoeken.filter((v) => v.methode === 'POST' && v.pad === pad).map((v) => v.body);
const geweigerd =
  (status: 409 | 422, reden: string): Route =>
  () => ({ status, lichaam: { message: reden, error: 'Geweigerd', statusCode: status, reden } });
const rijen = (naam: string) =>
  within(screen.getByRole('table', { name: naam }))
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell').map(celtekst));

const kijkNa = async (ingangsdag = '2026-12-15') => {
  await kaart('Toets bij de Wmo');
  fireEvent.change(dag(), { target: { value: ingangsdag } });
  nakijken();
};
const vraag = () => screen.findByRole('region', { name: /aanzetten vanaf .*\?$/ });
const metStand = (welke: Controle, stand: Partial<Controlestand>) => {
  bff.routes[`GET ${PAD}`] = ok({
    controles: controles.controles.map((c) => (c.controle === welke ? { ...c, ...stand } : c)),
  });
};

beforeEach(() => {
  bff.ingelogd(beheerder);
  bff.routes[`GET ${PAD}`] = ok(controles);
  bff.routes[`POST ${TOETS}/gevolgen`] = ok({ vervalt: 3 });
});

describe('de controles', () => {
  it('de kop, de weg terug, het doel, en per controle of ze aan staat en wat dat betekent', async () => {
    open();
    expect(await screen.findByRole('heading', { level: 1, name: 'Controles' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Terug naar de inrichting' }).getAttribute('href')).toBe(
      '/beheer/inrichting',
    );
    expect(screen.getByRole('link', { name: 'Inrichting' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Doel: inrichting beheren.', { exact: false })).toBeTruthy();
    for (const [titel, nu] of [
      ['Toets bij de Wmo', 'Staat nu uit. Een besluit van de Wmo gaat zonder toets'],
      ['Vaststellen door een ander bij de Wmo', 'Staat nu uit. Wie een besluit van de Wmo voorbereidde, mag het ook'],
      ['Alleen voor jezelf melden', 'Staat nu aan. Een inwoner mag alleen voor zichzelf melden.'],
    ] as const) {
      expect((await kaart(titel)).textContent).toContain(nu);
    }
  });

  it('alleen een controle die uit staat, is aan te zetten; uitzetten en intrekken kan hier niet, en dat staat er', async () => {
    open();
    await kaart('Laatste wijzigingen');
    expect(screen.getAllByRole('form').map((f) => f.getAttribute('aria-label'))).toEqual([
      'Toets bij de Wmo aanzetten',
      'Vaststellen door een ander bij de Wmo aanzetten',
    ]);
    expect(screen.getByText(/Een controle uitzetten vraagt een tweede persoon/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /intrekken|uitzetten/i })).toBeNull();
  });

  it('staat een controle nu aan maar gaat ze straks uit, dan is ze voor die dag weer aan te zetten', async () => {
    metStand('alleen-voor-jezelf', { gepland: [{ ingangsdag: '2027-02-01', aan: false }] });
    open();
    await kaart('Alleen voor jezelf melden');
    expect(rijen('Gepland: Alleen voor jezelf melden')).toEqual([['1 februari 2027', 'Uit']]);
    expect(formulier('Alleen voor jezelf melden')).toBeTruthy();
  });

  it('wat gepland staat, en wat er veranderde: van alle controles samen, de laatste eerst', async () => {
    open();
    await kaart('Laatste wijzigingen');
    expect(rijen('Gepland: Vaststellen door een ander bij de Wmo')).toEqual([['1 januari 2027', 'Aan']]);
    const TECHNISCH = 'Technisch beheer, buiten de werkplek om';
    const ANDER = 'Vaststellen door een ander bij de Wmo';
    expect(rijen('Laatste wijzigingen')).toEqual([
      [ANDER, 'Aan', '1 januari 2027', '13 november 2026 om 15:20', 'Lotte Synthetisch'],
      [ANDER, 'Geplande wijziging ingetrokken', '1 december 2026', '12 november 2026 om 11:00', TECHNISCH],
      [ANDER, 'Uit', '10 november 2026', '10 november 2026 om 09:30', TECHNISCH],
      ['Toets bij de Wmo', 'Uit', 'Stond er al', 'Voordat het platform dit bijhield', 'Niet bekend'],
    ]);
    expect(screen.queryByText(/Oudere staan hier niet/)).toBeNull();
  });

  it('zijn er oudere wijzigingen, dan staat dat er', async () => {
    metStand('andere-vaststeller', { meer: true });
    open();
    expect(
      await screen.findByText('Per controle staan hier de laatste 3 wijzigingen. Oudere staan hier niet.'),
    ).toBeTruthy();
  });

  it('staat alles aan en is er nooit iets vastgelegd, dan is er geen formulier', async () => {
    bff.routes[`GET ${PAD}`] = ok(controlesAllesAan);
    open();
    expect((await kaart('Laatste wijzigingen')).textContent).toContain('Er is nog niets vastgelegd.');
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it.each([
    [403, 'Alleen een beheerder kan de controles beheren.'],
    [500, 'De controles konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.'],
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

describe('een controle aanzetten', () => {
  it('eerst hoeveel besluiten er vervallen, daarna pas opslaan, met de versie van het scherm', async () => {
    bff.routes[`POST ${TOETS}/aanzetten`] = ok({});
    open();
    await kijkNa();
    const tekst = (await vraag()).textContent;
    expect(tekst).toContain('Toets bij de Wmo: aanzetten vanaf 15 december 2026?');
    expect(tekst).toContain('Vanaf die dag geldt: een collega toetst elk besluit van de Wmo vóór het vaststellen.');
    expect(tekst).toContain('Er wachten nu hoogstens 3 besluiten op vaststellen die zonder toets zijn aangeboden.');
    expect(tekst).toContain('Je kunt dit niet zelf terugdraaien.');
    expect(posts(`${TOETS}/gevolgen`)).toEqual([{ ingangsdag: '2026-12-15' }]);
    expect(posts(`${TOETS}/aanzetten`)).toEqual([]);

    klik('Ja, aanzetten');
    expect(
      await screen.findByText('Vastgelegd: vanaf 15 december 2026 staat de controle “Toets bij de Wmo” aan.'),
    ).toBeTruthy();
    expect(posts(`${TOETS}/aanzetten`)).toEqual([{ ingangsdag: '2026-12-15', versie: 2 }]);
    expect(bff.verzoeken.filter((v) => v.methode === 'GET' && v.pad === PAD)).toHaveLength(2);
    expect(dag().value).toBe('');
  });

  it.each([
    [0, 'Er wacht nu geen besluit op vaststellen dat zonder toets is aangeboden.'],
    [1, 'Er wacht nu hoogstens 1 besluit op vaststellen dat zonder toets is aangeboden.'],
  ])('bij %s besluiten', async (vervalt, tekst) => {
    bff.routes[`POST ${TOETS}/gevolgen`] = ok({ vervalt });
    open();
    await kijkNa();
    expect((await vraag()).textContent).toContain(tekst);
  });

  it('bij een andere controle staat er wat dat doet met wat er al loopt, en wat er al gepland staat', async () => {
    metStand('andere-vaststeller', {
      gepland: [
        { ingangsdag: '2027-01-01', aan: false },
        { ingangsdag: '2027-02-01', aan: true },
      ],
    });
    bff.routes[`POST ${PAD}/andere-vaststeller/gevolgen`] = ok({ vervalt: 0 });
    const TITEL = 'Vaststellen door een ander bij de Wmo';
    open();
    await kaart(TITEL);
    fireEvent.change(formulier(TITEL).getByLabelText('Gaat aan op', { exact: false, selector: 'input' }), {
      target: { value: '2027-01-01' },
    });
    nakijken(TITEL);
    const tekst = (await vraag()).textContent;
    expect(tekst).toContain('Dat geldt ook voor besluiten die dan al klaarliggen.');
    expect(tekst).toContain('Wat er al voor deze dag gepland staat, vervalt.');
    expect(tekst).toContain('Op 1 februari 2027 gaat daarna in wat er al gepland staat: aan.');
    expect(tekst).not.toContain('zonder toets');
  });

  it('zonder dag: er gaat niets naar de API, en de focus gaat naar de dag', async () => {
    open();
    await kijkNa('');
    expect(await formulier().findByText('Vul een bestaande dag in.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(dag()));
    // Het andere formulier zegt niets.
    expect(screen.getAllByText('Vul een bestaande dag in.')).toHaveLength(1);
    expect(bff.verzoeken.filter((v) => v.methode === 'POST')).toEqual([]);
  });

  it.each([
    ['dag in het verleden', 'Kies vandaag of een latere dag.'],
    ['niets veranderd', 'Dit is al wat er op die dag geldt.'],
  ])('bij het nakijken geweigerd met "%s": in woorden bij de dag', async (reden, tekst) => {
    bff.routes[`POST ${TOETS}/gevolgen`] = geweigerd(422, reden);
    open();
    await kijkNa();
    expect((await screen.findByRole('alert')).textContent).toBe(`Er is niets veranderd. ${tekst}`);
    await waitFor(() => expect(document.activeElement).toBe(dag()));
    expect(posts(`${TOETS}/aanzetten`)).toEqual([]);
  });

  it('was een collega eerder (409), dan staat de nieuwe stand er, met de melding en zonder open vraag', async () => {
    bff.routes[`POST ${TOETS}/aanzetten`] = geweigerd(409, 'intussen gewijzigd');
    open();
    await kijkNa();
    await vraag();
    metStand('toets', { gepland: [{ ingangsdag: '2027-03-01', aan: true }], versie: 6 });
    klik('Ja, aanzetten');
    expect((await screen.findByRole('alert')).textContent).toContain('Een collega wijzigde dit intussen.');
    expect(rijen('Gepland: Toets bij de Wmo')).toEqual([['1 maart 2027', 'Aan']]);
    expect(screen.queryByRole('button', { name: 'Ja, aanzetten' })).toBeNull();
    // De dag blijft staan, en de volgende poging stuurt de nieuwe versie mee.
    expect(dag().value).toBe('2026-12-15');
    bff.routes[`POST ${TOETS}/aanzetten`] = ok({});
    nakijken();
    await vraag();
    klik('Ja, aanzetten');
    await screen.findByText(/^Vastgelegd:/);
    expect(posts(`${TOETS}/aanzetten`).at(-1)).toEqual({ ingangsdag: '2026-12-15', versie: 6 });
  });

  it('annuleren wijzigt niets, en een andere dag sluit de vraag', async () => {
    open();
    await kijkNa();
    await vraag();
    klik('Annuleren');
    await waitFor(() => expect(document.activeElement).toBe(dag()));
    nakijken();
    await vraag();
    fireEvent.change(dag(), { target: { value: '2026-12-16' } });
    expect(screen.queryByRole('button', { name: 'Ja, aanzetten' })).toBeNull();
    expect(posts(`${TOETS}/aanzetten`)).toEqual([]);
  });
});
