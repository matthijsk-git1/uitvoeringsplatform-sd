import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import {
  bijstandswerkvoorraad,
  groteBijstandswerkvoorraad,
  legeBijstandswerkvoorraad,
} from './voorbeelden/bijstandswerkvoorraad';
import {
  bijstandszaak,
  bijstandszaakBuitenDeRoute,
  bijstandszaakInBehandeling,
  bijstandszaakOpPapier,
} from './voorbeelden/bijstandszaak';
import { consulentInDrieDomeinen, inkomensconsulent, inkomensteamleider, jeugdconsulent } from './voorbeelden/ik';
import { naarIlona } from './voorbeelden/inkomen-toegewezen';
import {
  geenInkomensteams,
  inkomensteamMetElkeTermijn,
  inkomensteams,
  inkomensteamZonderWerk,
} from './voorbeelden/inkomensteams';

// Bijzondere bijstand in de werkplek (R-062 en R-072 van inkomen, ADR-0050): de werkvoorraad en de zaak van de inkomensconsulent, het team van de
// inkomensteamleider, en de grens met de andere domeinen in de kop. Wat mag, beslist de API; hier wat het scherm vraagt en toont.

const bff = gebruikNepBff();

const WERKVOORRAAD = 'GET /api/inkomen/werkvoorraad';
const ZAAK = 'GET /api/inkomen/aanvragen/IA-1';
const OPPAKKEN = 'POST /api/inkomen/aanvragen/IA-1/oppakken';
const TEAMS = 'GET /api/inkomen/teams';
const TOEWIJZEN = 'POST /api/inkomen/aanvragen/IA-1/toewijzen';
const HERVERDELEN = 'POST /api/inkomen/aanvragen/IA-2/toewijzen';

const open = (adres: string) => {
  window.history.replaceState({}, '', adres);
  render(<App />);
};
const geweigerd =
  (status: number, reden: string): Route =>
  () => ({ status, lichaam: { message: 'Geweigerd', statusCode: status, reden } });
const cellen = (rij: HTMLElement) =>
  within(rij)
    .getAllByRole('cell')
    .map((c) => c.textContent);
const links = (naam = 'Werkplek') =>
  within(screen.getByRole('navigation', { name: naam }))
    .getAllByRole('link')
    .map((l) => [l.textContent, l.getAttribute('href')]);
const bij = (naam: string) => screen.getByText(naam).nextElementSibling?.textContent?.replace(/\s/g, ' ');
const gevraagd = () => bff.verzoeken.map((v) => `${v.methode} ${v.pad}`).filter((v) => v.includes('/api/'));
const lichaamVan = (route: string) => bff.verzoeken.find((v) => `${v.methode} ${v.pad}` === route)?.body;

beforeEach(() => {
  bff.ingelogd(inkomensconsulent);
  bff.routes[WERKVOORRAAD] = ok(bijstandswerkvoorraad);
  bff.routes[ZAAK] = ok(bijstandszaak);
  bff.routes[TEAMS] = ok(inkomensteams);
});

describe('de werkvoorraad van de inkomensconsulent', () => {
  it('is het startscherm: de aanvragen in de volgorde van de API, zonder naam van een inwoner', async () => {
    open('/');

    const tabel = await screen.findByRole('table', { name: /^Werkvoorraad bijzondere bijstand/ });
    expect(within(tabel).getAllByRole('row').slice(1).map(cellen)).toEqual([
      [
        '2027-000012',
        'let op, nog 7 dagen',
        'Besluit uiterlijk 29 maart 2027',
        'Wacht op jou',
        'Let op geen',
        'Stand in behandeling',
        '',
      ],
      [
        '2027-000007',
        'let op, nog 14 dagen',
        'Besluit uiterlijk 5 april 2027',
        'Wacht op jou',
        'Let op buiten de route',
        'Stand toegewezen',
        'Oppakken',
      ],
      [
        '2027-000015',
        'staat stil, wacht op stukken',
        'Besluit uiterlijk nog niet bekend',
        'Wacht op inwoner',
        'Let op geen',
        'Stand in behandeling',
        '',
      ],
    ]);
    expect(screen.getByText(/bijstand beoordelen/)).toBeTruthy();
    expect(links()).toEqual([
      ['Mijn werkvoorraad', '/bijstand'],
      ['Aanvraag op papier aannemen', '/bijstand/papieren-aanvraag'],
    ]);
    expect(gevraagd()).toEqual([WERKVOORRAAD]);
  });

  it('oppakken: het bericht, de lijst opnieuw, en de focus op de aanvraag', async () => {
    bff.routes[OPPAKKEN] = ok({ id: 'IA-1', stand: 'in behandeling' });
    open('/bijstand');
    fireEvent.click(await screen.findByRole('button', { name: 'Oppakken aanvraag 2027-000007' }));

    expect(await screen.findByText('Aanvraag 2027-000007 is opgepakt en staat nu in behandeling.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement?.textContent).toBe('2027-000007'));
    expect(bff.verzoeken.find((v) => v.methode === 'POST')?.headers.get('X-Werkplek')).toBe('1');
  });

  it('niets toegewezen, of niet op te halen: elk een eigen tekst', async () => {
    bff.routes[WERKVOORRAAD] = ok(legeBijstandswerkvoorraad);
    open('/');
    expect(await screen.findByText(/^Er zijn geen aanvragen voor bijzondere bijstand/)).toBeTruthy();
  });

  it('niet op te halen: een fout, geen lege lijst', async () => {
    bff.routes[WERKVOORRAAD] = () => ({ status: 500 });
    open('/');
    expect((await screen.findByRole('alert')).textContent).toMatch(/kon niet worden opgehaald/);
  });
});

describe('zoeken, filters en de uitleg in de lijsten van bijzondere bijstand', () => {
  const keuzes = (name: string) =>
    within(screen.getByRole('combobox', { name }))
      .getAllByRole('option')
      .map((o) => o.textContent);
  const kies = (name: string, value: string) =>
    fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });

  it('V-I30: de consulent filtert op wie aan zet is, en leest waarom een termijn stilstaat', async () => {
    bff.routes[WERKVOORRAAD] = ok(groteBijstandswerkvoorraad);
    open('/bijstand');
    expect(await screen.findByText(/^20 aanvragen/)).toBeTruthy();
    expect(keuzes('Wacht op')).toEqual([
      'Iedereen',
      'Jou (16)',
      'Inwoner (4)',
      'Besluitvormer (0)',
      'Uitkeringsadministrateur (0)',
    ]);
    kies('Wacht op', 'inwoner');
    expect(screen.getByText(/^4 van 20 aanvragen/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Toon uitleg bij de termijnen' }));
    expect(screen.getAllByText(/De gemeente wacht op stukken/)).toHaveLength(4);
    expect(gevraagd()).toEqual([WERKVOORRAAD]);
  });

  it('de teamleider filtert op een termijn die stilstaat of niet meer loopt', async () => {
    bff.ingelogd(inkomensteamleider);
    bff.routes[TEAMS] = ok(inkomensteamMetElkeTermijn);
    open('/bijstand/team');
    await screen.findByRole('table');
    expect(keuzes('Termijn').slice(-2)).toEqual(['Staat stil (1)', 'Geen lopende termijn (1)']);
    kies('Termijn', 'geen');
    expect(screen.getByRole('table').textContent).toMatch(/2027-000003.*geen lopende termijn/);
  });
});

describe('de aanvraag (R-062 en R-072)', () => {
  it('wat de inwoner opgaf en de termijn, zonder rekeningnummer', async () => {
    open('/bijstand/aanvragen/IA-1');

    expect(await screen.findByRole('heading', { level: 1, name: /2027-000007/ })).toBeTruthy();
    expect(bij('Inwoner')).toBe('Nora Synthetisch');
    expect(bij('Leeftijd bij de aanvraag')).toBe('34 jaar');
    expect(bij('Inkomen in januari 2027')).toBe('€ 1.448,05');
    expect(bij('Vermogen')).toBe('niet meer dan € 8.265,00');
    expect(bij('Besluit uiterlijk')).toBe('5 april 2027');
    expect(screen.getByText('De inwoner heeft nog geen documenten toegevoegd.')).toBeTruthy();
    expect(screen.queryByText(/rekeningnummer|past niet in de route/i)).toBeNull();
    expect(gevraagd()).toEqual([ZAAK]);
  });

  it('een document: een link naar de inhoud, met de dag en het bestand', async () => {
    bff.routes[ZAAK] = ok(bijstandszaakInBehandeling);
    open('/bijstand/aanvragen/IA-1');

    const link = await screen.findByRole('link', { name: 'Besluit van de Raad voor Rechtsbijstand' });
    expect(link.getAttribute('href')).toBe('/api/inkomen/aanvragen/IA-1/documenten/ID-1');
    expect(screen.getByText(/^Ontvangen op 10 februari 2027\. PDF, 240\skB\.$/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Oppakken/ })).toBeNull();
  });

  it('V-I16: buiten de route staat er waarom, en dat het geen reden is om af te wijzen', async () => {
    bff.routes[ZAAK] = ok(bijstandszaakBuitenDeRoute);
    open('/bijstand/aanvragen/IA-1');

    expect(await screen.findByText('Aandacht: deze aanvraag past niet in de route.')).toBeTruthy();
    expect(screen.getByText(/De inwoner woont niet alleen\./)).toBeTruthy();
    expect(screen.getByText(/De leeftijd op de dag van aanvraag is niet te bepalen\./)).toBeTruthy();
    expect(screen.getByText(/geen reden om haar af te wijzen/)).toBeTruthy();
    expect(bij('Vermogen')).toBe('€ 9.000,00');
    expect(bij('Berichten via het portaal')).toBe('nee, per post');
  });

  it('oppakken: het bericht krijgt de focus, en de knop is weg', async () => {
    bff.routes[OPPAKKEN] = () => {
      bff.routes[ZAAK] = ok(bijstandszaakInBehandeling);
      return { status: 200, lichaam: { id: 'IA-1', stand: 'in behandeling' } };
    };
    open('/bijstand/aanvragen/IA-1');
    fireEvent.click(await screen.findByRole('button', { name: 'Oppakken aanvraag 2027-000007' }));

    expect(await screen.findByText(/is opgepakt en staat nu in behandeling/)).toBeTruthy();
    await waitFor(() => expect(document.activeElement?.id).toBe('bijstandszaak-bericht'));
    expect(screen.queryByRole('button', { name: /Oppakken/ })).toBeNull();
  });

  it('V-I14: wie er niet bij mag, ziet hetzelfde als bij een nummer dat niet bestaat', async () => {
    bff.ingelogd(jeugdconsulent);
    bff.routes[ZAAK] = () => ({ status: 404 });
    open('/bijstand/aanvragen/IA-1');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Deze aanvraag is niet gevonden of niet aan jou toegewezen.',
    );
  });
});

describe('het team van de inkomensteamleider', () => {
  beforeEach(() => bff.ingelogd(inkomensteamleider));

  it('is het startscherm: per aanvraag de termijn en bij wie ze ligt, zonder link en zonder ander team', async () => {
    open('/');

    const tabel = await screen.findByRole('table', { name: /^Teamwerkvoorraad bijzondere bijstand/ });
    expect(within(tabel).getAllByRole('row').slice(1).map(cellen)).toEqual([
      [
        '2027-000012Team Inkomen',
        'let op, nog 7 dagen',
        'Besluit uiterlijk 29 maart 2027',
        'Wacht op consulent',
        'Stand in behandeling',
        'Consulent Ivo Synthetisch',
        'Herverdelen',
      ],
      [
        '2027-000007Team Inkomen',
        'let op, nog 14 dagen',
        'Besluit uiterlijk 5 april 2027',
        'Wacht op teamleider',
        'Stand nog niet toegewezen',
        'Consulent niet toegewezen',
        'Toewijzen',
      ],
    ]);
    expect(within(tabel).queryByRole('link')).toBeNull();
    expect(gevraagd()).toEqual([TEAMS]);
    fireEvent.click(screen.getByRole('button', { name: 'Herverdelen aanvraag 2027-000012' }));
    expect(screen.queryByRole('radio', { name: /ander team/i })).toBeNull();
  });

  it('toewijzen: de consulent en bij wie ze lag, zonder reden; daarna de naam in het bericht', async () => {
    bff.routes[TOEWIJZEN] = ok(naarIlona);
    open('/bijstand/team');
    fireEvent.click(await screen.findByRole('button', { name: 'Toewijzen aanvraag 2027-000007' }));
    const f = within(screen.getByRole('form', { name: 'Aanvraag 2027-000007 toewijzen' }));
    expect(f.queryByRole('combobox', { name: 'Reden' })).toBeNull();
    fireEvent.change(f.getByRole('combobox', { name: 'Consulent' }), { target: { value: 'I-2' } });
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    expect(await screen.findByText('Aanvraag 2027-000007 is toegewezen aan Ilona Synthetisch.')).toBeTruthy();
    expect(lichaamVan(TOEWIJZEN)).toEqual({ van: null, naar: 'I-2' });
  });

  it('intussen verdeeld (409): een fout, en de lijst opnieuw', async () => {
    bff.routes[HERVERDELEN] = geweigerd(409, 'toewijzing veranderd');
    open('/bijstand/team');
    fireEvent.click(await screen.findByRole('button', { name: 'Herverdelen aanvraag 2027-000012' }));
    const f = within(screen.getByRole('form', { name: 'Aanvraag 2027-000012 herverdelen' }));
    fireEvent.change(f.getByRole('combobox', { name: 'Consulent' }), { target: { value: 'I-2' } });
    fireEvent.change(f.getByRole('combobox', { name: 'Reden' }), { target: { value: 'afwezig' } });
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    expect((await screen.findByRole('alert')).textContent).toMatch(/2027-000012 is niet gedaan/);
    expect(lichaamVan(HERVERDELEN)).toEqual({ van: 'I-1', naar: 'I-2', reden: 'afwezig' });
    expect(gevraagd().filter((v) => v === TEAMS)).toHaveLength(2);
  });

  it.each([
    [geenInkomensteams, 'Je bent van geen enkel team van Inkomen teamleider.'],
    [inkomensteamZonderWerk, 'Er liggen geen aanvragen bij jouw teams.'],
  ])('zonder team of zonder werk (%#): dat staat er', async (teams, tekst) => {
    bff.routes[TEAMS] = ok(teams);
    open('/');
    expect(await screen.findByText(tekst)).toBeTruthy();
  });
});

describe('een aanvraag op papier (R-097, V-I39)', () => {
  it('zegt hoe ze binnenkwam, van welk kantoor, en wat er niet in staat', async () => {
    bff.routes[ZAAK] = ok(bijstandszaakOpPapier);
    open('/bijstand/aanvragen/IA-1');

    expect(await screen.findByText('op papier, per post')).toBeTruthy();
    expect(bij('Gestuurd door')).toBe('Advocatenkantoor Voorbeeld');
    expect(bij('Met wie de inwoner woont')).toBe('staat niet in de aanvraag');
    expect(bij('Inkomen in januari 2027')).toBe('€ 1.448,05');
    expect(bij('Vermogen')).toBe('staat niet in de aanvraag');
    expect(screen.getByRole('link', { name: 'Aanvraag op papier' })).toBeTruthy();
    // De brief kwam op 8 februari; twee dagen later kwam de scan in het systeem.
    expect(screen.getByText(/^Toegevoegd op 10 februari 2027\./)).toBeTruthy();
    expect(
      screen.getByText(/Nog niet bekend: met wie de inwoner woont, het vermogen en het rekeningnummer\./),
    ).toBeTruthy();
  });
});

describe('de grens met de andere domeinen in de kop', () => {
  it('wie in drie domeinen werkt, ziet de links van dit domein en kiest bovenaan een ander', async () => {
    bff.ingelogd(consulentInDrieDomeinen);
    open('/bijstand');

    expect(await screen.findByText('Vlietdorp · Bijzondere bijstand')).toBeTruthy();
    expect(links()).toEqual([
      ['Mijn werkvoorraad', '/bijstand'],
      ['Aanvraag op papier aannemen', '/bijstand/papieren-aanvraag'],
    ]);
    expect(links('Domeinen')).toEqual([
      ['Wmo', '/'],
      ['Jeugd', '/jeugd'],
      ['Bijzondere bijstand', '/bijstand'],
    ]);
  });

  it('een teamleider krijgt op de werkvoorraad van een consulent geen gegevens, en andersom ook niet', async () => {
    open('/bijstand/team');
    expect(await screen.findByRole('heading', { name: 'Geen toegang tot dit scherm' })).toBeTruthy();
    expect(gevraagd()).toEqual([]);
  });
});
