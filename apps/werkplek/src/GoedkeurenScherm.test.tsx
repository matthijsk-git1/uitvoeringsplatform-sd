import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { celtekst } from './test/celtekst';
import { gebruikNepBff, ok } from './test/nep-bff';
import { beheerder, beheerderEnGoedkeurder, goedkeurder } from './voorbeelden/ik';
import { geenVoorstellen, voorstellen } from './voorbeelden/voorstellen';

// Voorstellen beoordelen op `/beheer/goedkeuren` (R-079 en R-080, ADR-0052). De API toetst alles; het scherm toont wat er is voorgesteld, met de gevolgen, en
// stuurt alleen het nummer en bij afwijzen de reden.

const bff = gebruikNepBff();
const PAD = '/api/beheer/voorstellen';
const BELEID = 'Beleid bijzondere bijstand: nieuw beleid vanaf 1 maart 2027 tot en met 31 december 2027';
const TITEL = 'Toets bij de Wmo: uitzetten vanaf 4 januari 2027';

const open = (pad = '/beheer/goedkeuren') => {
  window.history.replaceState({}, '', pad);
  render(<App />);
};
const kaart = (naam = TITEL) => screen.findByRole('region', { name: naam });
const klik = (naam: string) => fireEvent.click(screen.getByRole('button', { name: naam }));
const posts = () => bff.verzoeken.filter((v) => v.methode === 'POST').map((v) => [v.pad, v.body]);
const weiger = (pad: string, status: number, reden: string) => {
  bff.routes[`POST ${pad}`] = () => ({ status, lichaam: { message: reden, statusCode: status, reden } });
};

beforeEach(() => {
  bff.ingelogd(goedkeurder);
  bff.routes[`GET ${PAD}`] = ok(voorstellen);
  bff.routes[`POST ${PAD}/7/goedkeuren`] = ok({});
  bff.routes[`POST ${PAD}/7/afwijzen`] = ok({});
});

describe('de voorstellen', () => {
  it('is het begin voor wie alleen goedkeurt, met alleen die link en het eigen doel', async () => {
    open('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Voorstellen goedkeuren' })).toBeTruthy();
    const navigatie = within(screen.getByRole('navigation', { name: 'Werkplek' }));
    expect(navigatie.getAllByRole('link').map((l) => l.textContent)).toEqual(['Goedkeuren']);
    expect(screen.getByText('Doel: inrichting goedkeuren.', { exact: false })).toBeTruthy();
  });

  it('wat er nu geldt, wat het wordt, wie het voorstelt en waarom, en de gevolgen', async () => {
    open();
    const van = within(await kaart());
    expect(
      within(van.getByRole('table'))
        .getAllByRole('row')
        .slice(1)
        .map((r) => within(r).getAllByRole('cell').map(celtekst)),
    ).toEqual([
      ['Staat nu', 'Aan'],
      ['Voorstel', 'Uitzetten vanaf 4 januari 2027'],
      ['Waarom', 'De proef met de toets op elk besluit is afgelopen.'],
      ['Voorgesteld door', 'Bram Synthetisch op 13 november 2026 om 15:20'],
    ]);
    const tekst = (await kaart()).textContent;
    expect(tekst).toContain('Vanaf 4 januari 2027 geldt: een besluit van de Wmo gaat zonder toets');
    expect(tekst).toContain('Er wachten nu hoogstens 3 besluiten op vaststellen die met toets zijn aangeboden.');
    expect(tekst).toContain('één persoon kan dan in zijn eentje een besluit van de Wmo voorbereiden en vaststellen');
  });

  it('nieuw beleid voor bijzondere bijstand: oud naast nieuw, met wat er anders wordt en wat er daarna geldt (R-080)', async () => {
    open();
    const van = within(await kaart(BELEID));
    const rijen = (naam: string) =>
      within(van.getByRole('table', { name: `${naam}: ${BELEID}` }))
        .getAllByRole('row')
        .slice(1)
        .map((r) => within(r).getAllByRole('cell').map(celtekst));
    expect(rijen('Oud en nieuw')).toEqual([
      ['Vrijgesteld inkomen', '100% van de norm', '110% van de norm', 'Ja'],
      ['Draagkracht', '35% van het inkomen daarboven', '25,5% van het inkomen daarboven', 'Ja'],
      ['Draagkrachtperiode', '12 maanden', '12 maanden', 'Nee'],
      ['Drempelbedrag', 'Het landelijke bedrag', '€\u00a0100,00, eigen bedrag', 'Ja'],
      ['Aanvraagtermijn', '3 maanden', 'Geen', 'Ja'],
      [
        'Bron',
        'Beleidsregels bijzondere bijstand 2027 (synthetisch)',
        'Beleidsregels bijzondere bijstand maart 2027 (synthetisch)',
        'Ja',
      ],
    ]);
    expect(rijen('Voorstel')).toEqual([
      ['Geldt', 'vanaf 1 maart 2027 tot en met 31 december 2027'],
      ['Waarom', 'Het college stelde de nieuwe beleidsregels vast.'],
      ['Voorgesteld door', 'Bram Synthetisch op 15 februari 2027 om 14:20'],
    ]);
    expect((await kaart(BELEID)).textContent).toContain('Let op: vanaf 1 januari 2028 is er geen beleid.');
    bff.routes[`POST ${PAD}/9/goedkeuren`] = ok({});
    klik(`Goedkeuren: ${BELEID}`);
    klik('Ja, goedkeuren');
    expect(await screen.findByText(`Goedgekeurd: ${BELEID}.`)).toBeTruthy();
    expect(posts()).toEqual([[`${PAD}/9/goedkeuren`, {}]]);
  });

  it('een eigen voorstel heeft geen knoppen', async () => {
    open();
    const eigen = await kaart('Alleen voor jezelf melden: niet meer aanzetten op 1 februari 2027');
    expect(eigen.textContent).toContain('Je deed dit voorstel zelf. Een andere goedkeurder beoordeelt het.');
    expect(within(eigen).queryByRole('button')).toBeNull();
  });

  it('wat er met eerdere voorstellen gebeurde', async () => {
    open();
    const eerder = within(await kaart('Eerdere voorstellen'));
    expect(
      eerder
        .getAllByRole('row')
        .slice(1)
        .map((r) => celtekst(within(r).getAllByRole('cell').at(-1) as HTMLElement)),
    ).toEqual([
      'Afgewezen door Gijs Synthetisch op 12 november 2026 om 10:00. Reden: Eerst overleggen met het team dat besluiten vaststelt.',
      'Vervallen: de ingangsdag ging voorbij',
      'Goedgekeurd door Gijs Synthetisch op 20 september 2026 om 11:00',
      'Vervallen: de controle is intussen gewijzigd',
      'Vervallen: het beleid is intussen gewijzigd',
    ]);
  });

  it('wacht er niets, dan staat dat er', async () => {
    bff.routes[`GET ${PAD}`] = ok(geenVoorstellen);
    open();
    expect(await screen.findByText('Er wacht geen voorstel op je oordeel.')).toBeTruthy();
    expect(screen.getByText('Er zijn nog geen eerdere voorstellen.')).toBeTruthy();
  });

  it.each([
    [403, 'Alleen een goedkeurder kan voorstellen beoordelen.'],
    [500, 'De voorstellen konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.'],
  ])('een %s: %s', async (status, tekst) => {
    bff.routes[`GET ${PAD}`] = () => ({ status });
    open();
    expect((await screen.findByRole('alert')).textContent).toBe(tekst);
  });

  it('een beheerder zonder de rol: geen scherm en geen link; met beide rollen staat de link naast de andere', async () => {
    bff.ingelogd(beheerder);
    open();
    expect(await screen.findByText('Dit scherm is er niet voor jouw rol.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Goedkeuren' })).toBeNull();
    expect(bff.verzoeken.filter((v) => v.pad.startsWith(PAD))).toEqual([]);
  });

  it('met beide rollen staat de link naast die van het beheer', async () => {
    bff.ingelogd(beheerderEnGoedkeurder);
    open();
    await kaart();
    const navigatie = within(screen.getByRole('navigation', { name: 'Werkplek' }));
    expect(navigatie.getAllByRole('link').map((l) => l.textContent)).toEqual([
      'Teams en medewerkers',
      'Inrichting',
      'Goedkeuren',
    ]);
  });
});

describe('beoordelen', () => {
  it('goedkeuren na een vraag: alleen het nummer gaat mee, en de lijst komt opnieuw', async () => {
    open();
    await kaart();
    klik(`Goedkeuren: ${TITEL}`);
    expect(posts()).toEqual([]);
    klik('Ja, goedkeuren');
    expect(await screen.findByText(`Goedgekeurd: ${TITEL}.`)).toBeTruthy();
    expect(posts()).toEqual([[`${PAD}/7/goedkeuren`, {}]]);
    expect(bff.verzoeken.filter((v) => v.methode === 'GET' && v.pad === PAD)).toHaveLength(2);
  });

  it('afwijzen vraagt een reden', async () => {
    open();
    await kaart();
    klik(`Afwijzen: ${TITEL}`);
    const vorm = within(screen.getByRole('form', { name: `Afwijzen: ${TITEL}` }));
    const veld = vorm.getByLabelText('Waarom wijs je het af', { exact: false });
    fireEvent.click(vorm.getByRole('button', { name: 'Afwijzen' }));
    expect(await vorm.findByText('Vul een reden in.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(veld));
    expect(posts()).toEqual([]);
    fireEvent.change(veld, { target: { value: 'Eerst overleggen.' } });
    fireEvent.click(vorm.getByRole('button', { name: 'Afwijzen' }));
    expect(await screen.findByText(`Afgewezen: ${TITEL}.`)).toBeTruthy();
    expect(posts()).toEqual([[`${PAD}/7/afwijzen`, { reden: 'Eerst overleggen.' }]]);
  });

  it.each([
    [409, 'intussen gewijzigd', 'Een collega wijzigde intussen waar dit voorstel over gaat, dus het klopt niet meer.'],
    [422, 'al afgehandeld', 'Een collega handelde dit voorstel intussen af.'],
    [422, 'voorstel verlopen', 'De ingangsdag van dit voorstel is voorbij.'],
  ])(
    'kan het niet meer (%s, %s), dan staat dat er, ook als het voorstel van de lijst is',
    async (status, reden, tekst) => {
      weiger(`${PAD}/7/goedkeuren`, status, reden);
      open();
      await kaart();
      klik(`Goedkeuren: ${TITEL}`);
      bff.routes[`GET ${PAD}`] = ok(geenVoorstellen);
      klik('Ja, goedkeuren');
      expect((await screen.findByRole('alert')).textContent).toContain(tekst);
      expect(screen.getByText('Er wacht geen voorstel op je oordeel.')).toBeTruthy();
    },
  );

  it('annuleren verandert niets, en de focus gaat terug naar de knop', async () => {
    open();
    await kaart();
    for (const wat of ['Goedkeuren', 'Afwijzen']) {
      klik(`${wat}: ${TITEL}`);
      klik('Annuleren');
      await waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toBe(`${wat}: ${TITEL}`));
    }
    expect(posts()).toEqual([]);
  });
});
