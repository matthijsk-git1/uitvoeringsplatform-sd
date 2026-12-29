import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { celtekst } from './test/celtekst';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { aanbodNogNiets, aanbodVlietdorp } from './voorbeelden/aanbod';
import { beheerder, teamleider } from './voorbeelden/ik';

// Welke aanbieder welke hulp levert, op `/beheer/inrichting/aanbod` (R-075, ADR-0052). Vóór het opslaan toetst de API de wijziging en telt ze wat er
// vervalt; daarna pas legt ze vast.

const bff = gebruikNepBff();
const PAD = '/api/beheer/inrichting/aanbod';

const open = async () => {
  window.history.replaceState({}, '', '/beheer/inrichting/aanbod');
  render(<App />);
  await screen.findByRole('region', { name: 'Aanbieders' });
};
const klik = (naam: string) => fireEvent.click(screen.getByRole('button', { name: naam }));
const kies = (naam: string) => fireEvent.click(screen.getByRole('radio', { name: naam }));
const veld = (naam: string) => screen.getByLabelText<HTMLInputElement>(naam, { selector: 'input, select' });
const vul = (naam: string, waarde: string) => fireEvent.change(veld(naam), { target: { value: waarde } });
const rijen = (naam: string) =>
  within(screen.getByRole('table', { name: naam }))
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell').map(celtekst));
const posts = () => bff.verzoeken.filter((v) => v.methode === 'POST').map((v) => [v.pad, v.body]);
const ongeldig =
  (reden: string): Route =>
  () => ({ status: 422, lichaam: { message: reden, error: 'Unprocessable Entity', statusCode: 422, reden } });
const gevolgen = (vervallen: number, zonderBesluit: number | null) => ok({ vervallen, zonderBesluit });

beforeEach(() => {
  bff.ingelogd(beheerder);
  bff.routes[`GET ${PAD}`] = ok(aanbodVlietdorp);
  bff.routes[`POST ${PAD}/gevolgen`] = gevolgen(0, 0);
  bff.routes[`POST ${PAD}`] = ok({ id: 'begeleiding' });
});

describe('het aanbod van een gemeente', () => {
  it('wat er geldt, wat er gepland staat, en de laatste dag van de aanbieder als die eerder stopt', async () => {
    await open();
    expect(screen.getByRole('heading', { level: 1, name: 'Aanbod van hulp' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Terug naar de inrichting' }).getAttribute('href')).toBe(
      '/beheer/inrichting',
    );
    expect(screen.getByText('Doel: inrichting beheren.', { exact: false })).toBeTruthy();
    expect(rijen('Voorzieningen van de Wmo').map((r) => r.slice(0, 3))).toEqual([
      [
        'begeleiding',
        'Aanbieder Vlietdorp (synthetisch), 02 Begeleiding, code VB01Vanaf 1 januari 2027: Zorg aan het Duin (synthetisch), 02 Begeleiding, code VB09',
        '30 juni 2027, dan stopt de aanbieder',
      ],
      ['dagbesteding', 'Zorg aan het Duin (synthetisch), 07 Dagbesteding, code VD07', '31 december 2026'],
    ]);
    expect(rijen('Aanbieders van ambulante jeugdhulp').map((r) => r.slice(0, 2))).toEqual([
      ['Aanbieder Vlietdorp (synthetisch)', 'VJ45'],
    ]);
    // Elke kolom heeft een kop.
    for (const tabel of screen.getAllByRole('table')) {
      const [kop, eerste] = within(tabel).getAllByRole('row');
      if (kop === undefined || eerste === undefined) throw new Error('een lege tabel');
      expect(within(kop).getAllByRole('columnheader').length).toBe(within(eerste).getAllByRole('cell').length);
    }
    expect(rijen('Aanbieders').map((r) => r[1])).toEqual(['00000014', '00000001']);
  });

  it('de laatste wijzigingen, met wie en in Nederlandse tijd', async () => {
    await open();
    expect(rijen('Laatste wijzigingen')).toEqual([
      [
        'begeleiding: Zorg aan het Duin (synthetisch), 02 Begeleiding, code VB09',
        '1 januari 2027',
        '13 november 2026 om 15:20',
        'Bram Synthetisch',
      ],
      [
        'begeleiding: geplande wijziging ingetrokken',
        '15 december 2026',
        '13 november 2026 om 15:15',
        'Bram Synthetisch',
      ],
      [
        'Aanbieder Aanbieder Vlietdorp (synthetisch): laatste dag 30 juni 2027',
        'Meteen',
        '12 november 2026 om 14:30',
        '1a2b3c4d-0000-4000-8000-000000000022',
      ],
      [
        'Ambulante jeugdhulp: Aanbieder Vlietdorp (synthetisch), categorie 45, code VJ45',
        'Vanaf het begin',
        '10 november 2026 om 09:30',
        'Technisch beheer, buiten de werkplek om',
      ],
      ['Voorziening begeleiding', 'Stond er al', 'Voordat het platform dit bijhield', 'Niet bekend'],
    ]);
  });

  it('nog niets ingesteld, zonder Jeugd: eerst een aanbieder', async () => {
    bff.routes[`GET ${PAD}`] = ok(aanbodNogNiets);
    await open();
    expect(screen.getByText('Voeg eerst een aanbieder toe. Daarna kun je een voorziening toevoegen.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Voorziening toevoegen' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Ambulante jeugdhulp' })).toBeNull();
    expect(screen.getByText('Er is nog niets vastgelegd.')).toBeTruthy();
  });

  it.each([
    [403, 'Alleen een beheerder kan het aanbod beheren.'],
    [500, 'Het aanbod kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.'],
  ])('een %s: %s, zonder knoppen', async (status, tekst) => {
    bff.routes[`GET ${PAD}`] = () => ({ status });
    window.history.replaceState({}, '', '/beheer/inrichting/aanbod');
    render(<App />);
    expect((await screen.findByRole('alert')).textContent).toBe(tekst);
    expect(screen.queryByRole('button', { name: 'Aanbieder toevoegen' })).toBeNull();
  });

  it('een teamleider: geen scherm, en de werkplek vraagt de API niets', async () => {
    bff.ingelogd(teamleider);
    window.history.replaceState({}, '', '/beheer/inrichting/aanbod');
    render(<App />);
    expect(await screen.findByText('Dit scherm is er niet voor jouw rol.')).toBeTruthy();
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/beheer'))).toEqual([]);
  });
});

describe('een wijziging nakijken en vastleggen', () => {
  const vraagProduct = async (dag = '2026-12-01') => {
    await open();
    klik('begeleiding wijzigen');
    kies('Een andere aanbieder of een ander product');
    vul('Aanbieder', 'aanbieder-duin');
    vul('Productcode', ' VB05 ');
    vul('Gaat in op', dag);
    klik('Wijziging nakijken');
  };
  const wijziging = {
    soort: 'product wijzigen',
    voorziening: 'begeleiding',
    aanbieder: 'aanbieder-duin',
    categorie: '02',
    code: ' VB05 ',
    ingangsdag: '2026-12-01',
  };

  it('een ander product: eerst wat er verandert en wat dat nu raakt, daarna pas vastleggen', async () => {
    bff.routes[`POST ${PAD}/gevolgen`] = gevolgen(2, 5);
    await vraagProduct();
    const vraag = await screen.findByRole('region', { name: 'begeleiding wijzigen vanaf 1 december 2026?' });
    for (const zin of [
      'Aanbieder: “Aanbieder Vlietdorp (synthetisch)” wordt “Zorg aan het Duin (synthetisch)”.',
      'Product: “02 Begeleiding, code VB01” wordt “02 Begeleiding, code VB05”.',
      'Op 1 januari 2027 gaat daarna in wat er al gepland staat.',
      'Hoogstens 2 aangeboden besluiten vervallen. De consulent moet ze opnieuw bekijken en aanbieden.',
      'Voor 5 aanvragen is er nog geen besluit.',
    ]) {
      expect(vraag.textContent).toContain(zin);
    }
    expect(posts()).toEqual([[`${PAD}/gevolgen`, wijziging]]);

    klik('Ja, wijzigen');
    const klaar = await screen.findByText('Vastgelegd: begeleiding wijzigt op 1 december 2026.');
    expect(posts().at(-1)).toEqual([PAD, wijziging]);
    await waitFor(() => expect(document.activeElement?.contains(klaar)).toBe(true));
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('wie de invoer daarna wijzigt, kijkt opnieuw na', async () => {
    await vraagProduct();
    await screen.findByRole('button', { name: 'Ja, wijzigen' });
    vul('Productcode', 'VB06');
    expect(screen.queryByRole('button', { name: 'Ja, wijzigen' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Wijziging nakijken' })).toBeTruthy();
  });

  it('een weigering bij het nakijken staat bij het veld, en er gaat geen wijziging weg', async () => {
    bff.routes[`POST ${PAD}/gevolgen`] = ongeldig('dag in het verleden');
    await vraagProduct('2020-01-01');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Er is niets veranderd. Kies vandaag of een latere dag.',
    );
    await waitFor(() => expect(document.activeElement).toBe(veld('Gaat in op')));
    expect(veld('Gaat in op').getAttribute('aria-invalid')).toBe('true');
    expect(posts().map(([pad]) => pad)).toEqual([`${PAD}/gevolgen`]);
  });

  it('een weigering bij het vastleggen: de vraag gaat dicht en de invoer blijft staan', async () => {
    bff.routes[`POST ${PAD}`] = ongeldig('aanbieder gestopt');
    await vraagProduct();
    fireEvent.click(await screen.findByRole('button', { name: 'Ja, wijzigen' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Deze aanbieder is op die dag al gestopt.');
    expect(screen.queryByRole('button', { name: 'Ja, wijzigen' })).toBeNull();
    expect(veld('Productcode').value).toBe(' VB05 ');
  });

  it('een storing bij het nakijken: er is zeker niets veranderd', async () => {
    bff.routes[`POST ${PAD}/gevolgen`] = () => ({ status: 502 });
    await vraagProduct();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Nakijken lukte niet. Er is niets veranderd; probeer het opnieuw.',
    );
  });

  it('lege velden: een fout per veld, met de focus op het eerste, en de API krijgt niets', async () => {
    await open();
    klik('Voorziening toevoegen');
    klik('Wijziging nakijken');
    for (const tekst of [
      'Vul een naam in van 1 tot 200 tekens.',
      'Kies een aanbieder.',
      'Kies een productcategorie.',
      'Vul een productcode in van 1 tot 5 letters en cijfers.',
      'Vul een bestaande dag in.',
    ]) {
      expect(screen.getByText(tekst)).toBeTruthy();
    }
    await waitFor(() => expect(document.activeElement).toBe(veld('Naam')));
    expect(posts()).toEqual([]);
  });
});

describe('wat er kan, per onderdeel', () => {
  const nagekeken = async (kop: string) => {
    expect(await screen.findByRole('region', { name: kop })).toBeTruthy();
    return posts().at(-1)?.[1];
  };
  const keuzes = () => screen.getAllByRole('radio').map((r) => r.closest('label')?.textContent.trim());

  it('een voorziening die al is aangevraagd: haar naam ligt vast', async () => {
    await open();
    klik('begeleiding wijzigen');
    expect(keuzes()).toEqual([
      'Een andere aanbieder of een ander product',
      'Een laatste dag geven',
      'De wijziging van 1 januari 2027 intrekken',
    ]);
    expect(screen.getByText('De naam ligt vast, want iemand vroeg deze voorziening al aan.')).toBeTruthy();
    klik('dagbesteding wijzigen');
    expect(keuzes()).toEqual([
      'Een andere aanbieder of een ander product',
      'De laatste dag verzetten',
      'De laatste dag weghalen',
      'De naam verbeteren',
    ]);
  });

  it('een geplande wijziging intrekken vraagt geen invoer, wel een vraag vooraf', async () => {
    await open();
    klik('begeleiding wijzigen');
    kies('De wijziging van 1 januari 2027 intrekken');
    klik('Gevolgen nakijken');
    expect(await nagekeken('begeleiding: wijziging van 1 januari 2027 intrekken?')).toEqual({
      soort: 'geplande wijziging intrekken',
      van: { domein: 'wmo', voorziening: 'begeleiding' },
      ingangsdag: '2027-01-01',
    });
  });

  it('een laatste dag weghalen, en een naam verbeteren', async () => {
    await open();
    klik('dagbesteding wijzigen');
    kies('De laatste dag weghalen');
    klik('Gevolgen nakijken');
    expect(await nagekeken('Laatste dag van dagbesteding weghalen?')).toEqual({
      soort: 'laatste dag product',
      van: { domein: 'wmo', voorziening: 'voorziening-dagbesteding' },
      laatsteDag: null,
    });
    kies('De naam verbeteren');
    expect(veld('Naam').value).toBe('dagbesteding');
    vul('Naam', 'dagopvang');
    klik('Wijziging nakijken');
    expect(await nagekeken('Naam van dagbesteding verbeteren?')).toEqual({
      soort: 'voorziening hernoemen',
      voorziening: 'voorziening-dagbesteding',
      naam: 'dagopvang',
    });
    // Een andere naam raakt geen besluiten: dan staat er geen aantal.
    expect(screen.queryByText(/aangeboden besluit/)).toBeNull();
  });

  it('een nieuwe voorziening is voor inwoners meteen aan te vragen; dat staat er vooraf', async () => {
    await open();
    klik('Voorziening toevoegen');
    vul('Naam', 'hulp bij het huishouden');
    vul('Aanbieder', 'aanbieder-duin');
    vul('Productcategorie', '01');
    vul('Productcode', 'VH01');
    vul('Gaat in op', '2027-01-01');
    klik('Wijziging nakijken');
    expect(await nagekeken('Voorziening hulp bij het huishouden toevoegen?')).toEqual({
      soort: 'voorziening toevoegen',
      naam: 'hulp bij het huishouden',
      aanbieder: 'aanbieder-duin',
      categorie: '01',
      code: 'VH01',
      ingangsdag: '2027-01-01',
    });
    expect(screen.getByRole('region', { name: /toevoegen\?/ }).textContent).toContain(
      'Een inwoner kan de voorziening meteen aanvragen',
    );
  });

  it('Jeugd: alleen een aanbieder die er nog niet bij staat; de API telt daar geen aanvragen', async () => {
    bff.routes[`POST ${PAD}/gevolgen`] = gevolgen(0, null);
    await open();
    klik('Aanbieder voor Jeugd toevoegen');
    expect(within(veld('Aanbieder')).getAllByRole('option').map(celtekst)).toEqual([
      'Kies een aanbieder',
      'Zorg aan het Duin (synthetisch)',
    ]);
    vul('Aanbieder', 'aanbieder-duin');
    vul('Productcode', 'PJ45');
    vul('Gaat in op', '2027-01-01');
    klik('Wijziging nakijken');
    expect(await nagekeken('Product van Zorg aan het Duin (synthetisch) vastleggen vanaf 1 januari 2027?')).toEqual({
      soort: 'jeugdproduct wijzigen',
      aanbieder: 'aanbieder-duin',
      code: 'PJ45',
      ingangsdag: '2027-01-01',
    });
    expect(screen.queryByText(/nog geen besluit/)).toBeNull();
  });

  it('een aanbieder: toevoegen met een AGB-code, een laatste dag geven', async () => {
    await open();
    klik('Aanbieder toevoegen');
    vul('Naam', 'Zorg Zuid');
    vul('AGB-code', '00000025');
    klik('Wijziging nakijken');
    expect(await nagekeken('Aanbieder Zorg Zuid toevoegen?')).toEqual({
      soort: 'aanbieder toevoegen',
      naam: 'Zorg Zuid',
      agbCode: '00000025',
    });
    klik('Zorg aan het Duin (synthetisch) wijzigen');
    kies('Een laatste dag geven');
    vul('Laatste dag', '2027-03-31');
    klik('Wijziging nakijken');
    expect(await nagekeken('Zorg aan het Duin (synthetisch): stoppen na 31 maart 2027?')).toEqual({
      soort: 'laatste dag aanbieder',
      aanbieder: 'aanbieder-duin',
      laatsteDag: '2027-03-31',
    });
  });

  it('één formulier tegelijk, en sluiten brengt de focus terug naar de knop', async () => {
    await open();
    klik('Aanbieder toevoegen');
    klik('dagbesteding wijzigen');
    expect(screen.getAllByRole('form').map((f) => f.getAttribute('aria-label'))).toEqual(['dagbesteding wijzigen']);
    klik('Sluiten');
    expect(screen.queryByRole('form')).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'dagbesteding wijzigen' })),
    );
  });
});
