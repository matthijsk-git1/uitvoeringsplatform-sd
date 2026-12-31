import { cleanup, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { celtekst } from './test/celtekst';
import { gebruikNepBff, ok } from './test/nep-bff';
import { beheerder, consulent } from './voorbeelden/ik';
import { deelsIngericht, ingericht, nogNiets } from './voorbeelden/inrichting';

// De inrichting op `/beheer/inrichting` (R-050, AUD-014): dit scherm zelf is om te lezen, met een link naar wat de beheerder wijzigt (R-074), en per onderdeel wanneer het voor het laatst veranderde.

const bff = gebruikNepBff();
const PAD = 'GET /api/beheer/inrichting';

const open = () => {
  window.history.replaceState({}, '', '/beheer/inrichting');
  render(<App />);
};
const kaart = (naam: string) => screen.findByRole('region', { name: naam });
/** De rijen van een tabel als tekst, zonder de koppen. */
const rijen = async (naam: string) =>
  within(await screen.findByRole('table', { name: naam }))
    .getAllByRole('row')
    .slice(1)
    .map((rij) => within(rij).getAllByRole('cell').map(celtekst));
/** Een gegeven in een kaart: de term met wat erbij staat. */
const gegeven = async (naam: string, term: string) => {
  const dt = within(await kaart(naam)).getByText(term);
  return dt.nextElementSibling?.textContent;
};

beforeEach(() => {
  bff.ingelogd(beheerder);
  bff.routes[PAD] = ok(ingericht);
});

describe('de inrichting van de gemeente', () => {
  it('de kop, het doel en de link in de navigatie; de ondertekening, het aanbod, de verdeelregels, de signaalgrenzen, de controles en het beleid zijn te wijzigen, op een eigen scherm (R-074 t/m R-080)', async () => {
    open();
    expect(await screen.findByRole('heading', { level: 1, name: 'Inrichting van de gemeente' })).toBeTruthy();
    expect(screen.getByText('Doel: inrichting beheren.', { exact: false })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Inrichting' }).getAttribute('aria-current')).toBe('page');
    await kaart('Verdeelregels');
    expect(screen.queryByRole('form')).toBeNull();
    expect(
      screen.getAllByRole('link', { name: /(?<!^Controle.*)wijzigen$/ }).map((link) => link.getAttribute('href')),
    ).toEqual([
      '/beheer/inrichting/ondertekening/wmo',
      '/beheer/inrichting/ondertekening/jeugd',
      '/beheer/inrichting/ondertekening/inkomen',
      // Voorzieningen, producten en aanbieders.
      ...Array<string>(3).fill('/beheer/inrichting/aanbod'),
      '/beheer/inrichting/beleid',
      ...['anker', 'noord', 'oost'].map((team) => `/beheer/inrichting/verdeelregel/${team}`),
      '/beheer/inrichting/signaalgrenzen',
    ]);
    // Bij het toetsen en vaststellen, en bij het melden.
    expect(screen.getAllByRole('link', { name: /^Controle.* wijzigen$/ }).map((l) => l.getAttribute('href'))).toEqual(
      Array<string>(2).fill('/beheer/inrichting/controles'),
    );
    expect(screen.getAllByRole('button').map((knop) => knop.textContent)).toEqual(['Uitloggen', 'Meer over dit doel']);
  });

  it('de toets, wie er ondertekent en wat er bij het melden mag', async () => {
    open();
    expect(
      await gegeven('Toetsen en vaststellen', 'Een collega toetst elk besluit van de Wmo vóór het vaststellen'),
    ).toBe('Ja, altijd');
    expect(
      await gegeven('Toetsen en vaststellen', 'Wie een besluit van de Wmo voorbereidde, mag het vaststellen'),
    ).toBe('Nee');
    expect(await rijen('Ondertekening')).toEqual([
      ['Wmo', 'teammanager Wmo', 'Mandaatbesluit Vlietdorp 2026 (synthetisch)', 'Wijzigen'],
      ['Jeugd', 'teammanager Jeugd', 'Mandaatbesluit Jeugd Vlietdorp 2026 (synthetisch)', 'Wijzigen'],
      ['Inkomen', 'teammanager Inkomen', 'Mandaatbesluit Inkomen Vlietdorp 2027 (synthetisch)', 'Wijzigen'],
    ]);
    expect(await gegeven('Melden en berichten', 'Een inwoner mag melden voor iemand anders')).toBe('Ja');
    expect(await gegeven('Melden en berichten', 'Gemeentecode in berichten aan aanbieders')).toBe('0518');
  });

  it('de voorzieningen, producten, aanbieders en bewaartermijnen', async () => {
    open();
    expect(await rijen('Voorzieningen')).toEqual([
      ['begeleiding', 'Wmo'],
      ['hulp bij het huishouden', 'Wmo'],
      ['ambulante jeugdhulp', 'Jeugd'],
    ]);
    expect((await rijen('Producten')).slice(1)).toEqual([
      ['hulp bij het huishouden', 'Wmo', 'Aanbieder Vlietdorp (synthetisch)', '01', 'VH01', '31 december 2026'],
      ['ambulante jeugdhulp', 'Jeugd', 'Aanbieder Vlietdorp (synthetisch)', '45', 'VJ45', 'Geen'],
    ]);
    expect(await rijen('Aanbieders')).toEqual([['Aanbieder Vlietdorp (synthetisch)', '00000001', 'Geen']]);
    expect((await rijen('Bewaartermijnen'))[0]).toEqual([
      'Wmo-voorziening verstrekt',
      'Wmo',
      '15 jaar',
      '8.1.1',
      'Wmo 2015 art. 5.3.4',
    ]);
    expect((await rijen('Bewaartermijnen')).slice(2).map((r) => r.slice(0, 3))).toEqual([
      ['Uitkering of inkomensvoorziening verstrekt', 'Inkomen', '10 jaar'],
      ['Uitkering of inkomensvoorziening geweigerd', 'Inkomen', '5 jaar'],
      ['Voorziening in het sociaal domein afgebroken', 'Inkomen', '6 weken'],
    ]);
  });

  it('de bedragen voor bijzondere bijstand, met wie ze vaststelt', async () => {
    open();
    const bedragen = await rijen('Bedragen voor bijzondere bijstand');
    expect(bedragen[0]?.map((c) => c.replace(/\s/g, ' '))).toEqual([
      'norm alleenstaande',
      '€ 1.448,05',
      '1 januari 2027',
      '30 juni 2027',
      'Het Rijk',
      'B-076',
    ]);
    expect(bedragen.slice(3).map((r) => [r[1], r[4]])).toEqual([
      ['110%', 'De gemeente'],
      ['35%', 'De gemeente'],
      ['12 maanden', 'De gemeente'],
      ['Nee', 'De gemeente'],
      ['3 maanden', 'De gemeente'],
    ]);
  });

  it('per team de verdeelregel, ook als er nog niets is vastgelegd', async () => {
    open();
    expect(await rijen('Verdeelregels')).toEqual([
      ['Anker', 'De consulent met de minste open meldingen', '1', 'Wijzigen'],
      ['Team Noord', 'De teamleider wijst elke melding toe', '2', 'Wijzigen'],
      ['Team Oost', 'De teamleider wijst elke melding toe', 'Geen', 'Wijzigen'],
    ]);
    expect(screen.getByRole('link', { name: 'Team Noord' }).getAttribute('href')).toBe('/beheer/teams/noord');
    expect(screen.getByRole('link', { name: 'Verdeelregel van Team Oost wijzigen' }).getAttribute('href')).toBe(
      '/beheer/inrichting/verdeelregel/oost',
    );
  });

  it('per termijn vanaf hoeveel dagen ze op "Let op" staat', async () => {
    open();
    expect(await rijen('Signaalgrenzen')).toEqual([
      ['Onderzoek bij de Wmo', '21 dagen of minder'],
      ['Beslissen bij de Wmo', '5 dagen of minder'],
      ['Beslissen bij Jeugd', '14 dagen of minder'],
      ['Beslissen bij Inkomen', '14 dagen of minder'],
    ]);
  });

  it('per onderdeel wanneer het voor het laatst veranderde, in Nederlandse tijd', async () => {
    open();
    expect((await kaart('Toetsen en vaststellen')).textContent).toContain(
      'Laatst gewijzigd: 2 november 2026 om 11:00.',
    );
    expect((await kaart('Ondertekening')).textContent).toContain('Laatst gewijzigd: 12 november 2026 om 14:30.');
    expect((await kaart('Aanbieders')).textContent).toContain('Niet gewijzigd sinds het platform dat bijhoudt.');
  });

  it('wat nog niet is ingesteld, staat er met het gevolg', async () => {
    bff.routes[PAD] = ok(deelsIngericht);
    open();
    expect(
      await gegeven('Toetsen en vaststellen', 'Een collega toetst elk besluit van de Wmo vóór het vaststellen'),
    ).toBe('Nee, nooit');
    expect((await rijen('Ondertekening'))[1]).toEqual([
      'Jeugd',
      'Nog niet ingesteld',
      'Nog niet ingesteld',
      'Wijzigen',
    ]);
    expect((await kaart('Ondertekening')).textContent).toContain(
      'Zonder functie en mandaatbesluit kan niemand een besluit van dat domein vaststellen.',
    );
    expect((await kaart('Producten')).textContent).toContain('Er zijn nog geen producten.');
    expect(await rijen('Verdeelregels')).toEqual([
      ['Team West', 'De teamleider wijst elke melding toe', 'Geen', 'Wijzigen'],
    ]);
  });

  it('het artikel uit de verordening jeugdhulp: met wat het doet, en wat er niet kan zolang het er niet staat (R-093 van jeugd)', async () => {
    const ARTIKEL = 'Artikel in de verordening over eigen mogelijkheden';
    open();
    expect(await gegeven('Jeugdhulp afwijzen', ARTIKEL)).toBe(
      'Verordening jeugdhulp Vlietdorp 2027 (synthetisch), art. 5',
    );
    cleanup();
    bff.routes[PAD] = ok(deelsIngericht);
    open();
    expect(await gegeven('Jeugdhulp afwijzen', ARTIKEL)).toBe('Nog niet ingesteld');
    expect((await kaart('Jeugdhulp afwijzen')).textContent).toContain('kan een consulent jeugdhulp niet afwijzen');
  });

  it('een gemeente zonder instellingen', async () => {
    bff.routes[PAD] = ok(nogNiets);
    open();
    for (const naam of ['Toetsen en vaststellen', 'Ondertekening', 'Melden en berichten']) {
      expect((await kaart(naam)).textContent).toContain('Nog niet ingesteld.');
    }
  });

  it.each([
    [403, 'Alleen een beheerder kan de inrichting bekijken.'],
    [500, 'De inrichting kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.'],
  ])('een fout %i van de API staat er in woorden', async (status, tekst) => {
    bff.routes[PAD] = () => ({ status });
    open();
    expect((await screen.findByRole('alert')).textContent).toContain(tekst);
  });

  it('zonder de rol beheerder is het scherm er niet', async () => {
    bff.ingelogd(consulent);
    open();
    expect(await screen.findByRole('heading', { name: 'Geen toegang tot dit scherm' })).toBeTruthy();
    expect(bff.verzoeken.some((v) => v.pad === '/api/beheer/inrichting')).toBe(false);
  });
});
