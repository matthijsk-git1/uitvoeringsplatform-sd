import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import type { Ondertekeningsoverzicht } from './bff/ondertekening';
import { celtekst } from './test/celtekst';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { beheerder, teamleider } from './voorbeelden/ik';
import { ondertekeningNogNiets, ondertekeningWmo } from './voorbeelden/ondertekening';

// Wie een besluit ondertekent, op `/beheer/inrichting/ondertekening/:domein` (R-074, ADR-0052). Vóór het opslaan staat er wat er verandert; de
// API toetst alles en weigert met een vaste reden.

const bff = gebruikNepBff();
const WMO = '/api/beheer/inrichting/ondertekening/wmo';

const open = (domein = 'wmo') => {
  window.history.replaceState({}, '', `/beheer/inrichting/ondertekening/${domein}`);
  render(<App />);
};
const kaart = (naam: string) => screen.findByRole('region', { name: naam });
const veld = (naam: string) => screen.getByLabelText<HTMLInputElement>(naam, { exact: false, selector: 'input' });
const typ = (naam: string, waarde: string) => fireEvent.change(veld(naam), { target: { value: waarde } });
const klik = (naam: string) => fireEvent.click(screen.getByRole('button', { name: naam }));
const posts = () => bff.verzoeken.filter((v) => v.methode === 'POST');
const ongeldig =
  (reden: string): Route =>
  () => ({ status: 422, lichaam: { message: reden, error: 'Unprocessable Entity', statusCode: 422, reden } });
const rijen = (naam: string) =>
  within(screen.getByRole('table', { name: naam }))
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell').map(celtekst));

/** Vult een andere functie en een dag in, en kijkt de wijziging na. */
const vraagWijziging = async (dag = '2027-02-01') => {
  await kaart('Wijzigen');
  typ('Functie onder het besluit', ' directeur Wmo ');
  typ('Gaat in op', dag);
  klik('Wijziging nakijken');
};
const metStand = (stand: Partial<Ondertekeningsoverzicht>) => {
  bff.routes[`GET ${WMO}`] = ok({ ...ondertekeningWmo, ...stand });
};

beforeEach(() => {
  bff.ingelogd(beheerder);
  bff.routes[`GET ${WMO}`] = ok(ondertekeningWmo);
  bff.routes['GET /api/beheer/inrichting/ondertekening/jeugd'] = ok(ondertekeningNogNiets);
});

describe('wie een besluit ondertekent', () => {
  it('de kop, de weg terug, het doel, en wat er nu geldt', async () => {
    open();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ondertekening van besluiten van de Wmo' }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Terug naar de inrichting' }).getAttribute('href')).toBe(
      '/beheer/inrichting',
    );
    expect(screen.getByRole('link', { name: 'Inrichting' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Doel: inrichting beheren.', { exact: false })).toBeTruthy();
    expect((await kaart('Geldt nu')).textContent).toContain('teammanager Wmo');
  });

  it('wat gepland staat, en wat er veranderde, met wie en in Nederlandse tijd', async () => {
    open();
    await kaart('Gepland');
    expect(rijen('Gepland').map((r) => r.slice(0, 3))).toEqual([
      ['1 januari 2027', 'afdelingshoofd Wmo', 'Mandaatbesluit Vlietdorp 2027 (synthetisch)'],
    ]);
    const wijzigingen = rijen('Laatste wijzigingen');
    expect(wijzigingen[0]?.slice(1, 4)).toEqual(['1 januari 2027', '13 november 2026 om 15:20', 'Bram Synthetisch']);
    expect(wijzigingen[1]?.[0]).toBe('Geplande wijziging ingetrokken');
    expect(wijzigingen[2]?.[3]).toBe('1a2b3c4d-0000-4000-8000-000000000022');
    expect(wijzigingen[3]?.[3]).toBe('Technisch beheer, buiten de werkplek om');
    expect(wijzigingen[4]).toEqual([
      'teammanager Wmo, geen mandaatbesluit',
      'Stond er al',
      'Voordat het platform dit bijhield',
      'Niet bekend',
      '',
    ]);
  });

  it('nog niets ingesteld: dat staat er, met het gevolg', async () => {
    open('jeugd');
    expect((await kaart('Geldt nu')).textContent).toContain(
      'Zonder functie en mandaatbesluit kan niemand een besluit van Jeugd vaststellen.',
    );
    expect(screen.getByText('Er is nog niets vastgelegd.')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Gepland' })).toBeNull();
  });

  it.each([
    [400, 'Dit domein bestaat niet.'],
    [403, 'Alleen een beheerder kan de ondertekening beheren.'],
    [500, 'De ondertekening kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.'],
  ])('een %s: %s, zonder formulier', async (status, tekst) => {
    bff.routes[`GET ${WMO}`] = () => ({ status });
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

describe('wijzigen', () => {
  it('eerst wat er verandert en wat dat voor aangeboden besluiten betekent, daarna pas opslaan', async () => {
    bff.routes[`POST ${WMO}`] = ok({});
    open();
    await vraagWijziging();
    const vraag = await screen.findByRole('region', { name: 'Ondertekening wijzigen vanaf 1 februari 2027?' });
    expect(vraag.textContent).toContain('Functie: “teammanager Wmo” wordt “directeur Wmo”.');
    expect(vraag.textContent).toContain('Mandaatbesluit: blijft “Mandaatbesluit Vlietdorp 2026 (synthetisch)”.');
    expect(vraag.textContent).toContain('Er wachten nu 2 aangeboden besluiten op een antwoord.');
    expect(posts()).toEqual([]);

    klik('Ja, wijzigen');
    expect(await screen.findByText('Vastgelegd: dit gaat in op 1 februari 2027.')).toBeTruthy();
    expect(posts().map((v) => v.body)).toEqual([
      {
        functie: ' directeur Wmo ',
        mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
        ingangsdag: '2027-02-01',
      },
    ]);
    // Daarna opnieuw opgehaald, en de dag is weer leeg.
    expect(bff.verzoeken.filter((v) => v.methode === 'GET' && v.pad === WMO)).toHaveLength(2);
    expect(veld('Gaat in op').value).toBe('');
  });

  it.each([
    [0, 'Er wacht nu geen aangeboden besluit op een antwoord.'],
    [1, 'Er wacht nu 1 aangeboden besluit op een antwoord. Is dat op die dag nog niet vastgesteld'],
  ])('met %s aangeboden besluiten: %s', async (aangeboden, tekst) => {
    metStand({ aangeboden });
    open();
    await vraagWijziging();
    expect((await screen.findByRole('region', { name: /^Ondertekening wijzigen vanaf/ })).textContent).toContain(tekst);
  });

  it('de eerste keer: er staat dat er nog niets was ingesteld', async () => {
    open('jeugd');
    await kaart('Wijzigen');
    typ('Functie onder het besluit', 'teammanager Jeugd');
    typ('Mandaatbesluit', 'Mandaatbesluit Jeugd 2027 (synthetisch)');
    typ('Gaat in op', '2027-02-01');
    klik('Wijziging nakijken');
    expect((await screen.findByRole('region', { name: /^Ondertekening wijzigen vanaf/ })).textContent).toContain(
      'Functie: nog niet ingesteld wordt “teammanager Jeugd”.',
    );
  });

  it('wat al gepland staat: op dezelfde dag vervalt het, en later gaat het daarna gewoon in', async () => {
    open();
    await vraagWijziging('2027-01-01');
    expect((await screen.findByRole('region', { name: /^Ondertekening wijzigen vanaf/ })).textContent).toContain(
      'Wat er al voor deze dag gepland staat, vervalt.',
    );
    typ('Gaat in op', '2026-12-15');
    expect(screen.queryByRole('region', { name: /^Ondertekening wijzigen vanaf/ })).toBeNull();
    klik('Wijziging nakijken');
    expect((await screen.findByRole('region', { name: /^Ondertekening wijzigen vanaf/ })).textContent).toContain(
      'Op 1 januari 2027 gaat daarna in wat er al gepland staat.',
    );
  });

  it('een leeg veld: er gaat niets naar de API, en de focus gaat naar het eerste lege veld', async () => {
    open();
    await kaart('Wijzigen');
    typ('Functie onder het besluit', '  ');
    klik('Wijziging nakijken');
    expect(await screen.findByText('Vul een functie in van 1 tot 200 tekens.')).toBeTruthy();
    expect(screen.getByText('Vul een bestaande dag in.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(veld('Functie onder het besluit')));
    expect(screen.queryByRole('button', { name: 'Ja, wijzigen' })).toBeNull();
    expect(posts()).toEqual([]);
  });

  it.each([
    ['dag in het verleden', 'Kies vandaag of een latere dag.', 'Gaat in op'],
    ['niets veranderd', 'Dit is al wat er op die dag geldt.', 'Functie onder het besluit'],
    ['mandaatbesluit ongeldig', 'Vul een mandaatbesluit in van 1 tot 200 tekens.', 'Mandaatbesluit'],
  ])('geweigerd met "%s": in woorden bij het veld', async (reden, tekst, naam) => {
    bff.routes[`POST ${WMO}`] = ongeldig(reden);
    open();
    await vraagWijziging();
    klik('Ja, wijzigen');
    expect((await screen.findByRole('alert')).textContent).toBe(`Er is niets veranderd. ${tekst}`);
    await waitFor(() => expect(document.activeElement).toBe(veld(naam)));
    // Wat was ingevuld, blijft staan.
    expect(veld('Functie onder het besluit').value).toBe(' directeur Wmo ');
  });

  it('annuleren wijzigt niets en zet de focus terug', async () => {
    open();
    await vraagWijziging();
    klik('Annuleren');
    await waitFor(() => expect(document.activeElement).toBe(veld('Functie onder het besluit')));
    expect(posts()).toEqual([]);
  });

  it('terugzetten vult het formulier in; er verandert nog niets', async () => {
    open();
    await kaart('Laatste wijzigingen');
    klik('Terugzetten: teamleider Wmo, Mandaatbesluit Vlietdorp 2026 (synthetisch)');
    expect(veld('Functie onder het besluit').value).toBe('teamleider Wmo');
    expect(veld('Gaat in op').value).toBe('');
    await waitFor(() => expect(document.activeElement).toBe(veld('Functie onder het besluit')));
    expect(posts()).toEqual([]);
    // Wat er nu al geldt, wat nog ingaat, wat is ingetrokken en wat niet compleet is, heeft geen knop.
    expect(screen.getAllByRole('button', { name: /^Terugzetten/ })).toHaveLength(1);
  });
});

describe('terugzetten terwijl er iets openstaat', () => {
  const TERUGZETTEN = 'Terugzetten: teamleider Wmo, Mandaatbesluit Vlietdorp 2026 (synthetisch)';

  it('de vraag over de vorige invoer gaat dicht', async () => {
    open();
    await vraagWijziging();
    expect(await screen.findByRole('button', { name: 'Ja, wijzigen' })).toBeTruthy();
    klik(TERUGZETTEN);
    expect(screen.queryByRole('button', { name: 'Ja, wijzigen' })).toBeNull();
    expect(veld('Functie onder het besluit').value).toBe('teamleider Wmo');
    expect(screen.getByRole('button', { name: 'Wijziging nakijken' })).toBeTruthy();
  });

  it('een fout bij een leeg veld verdwijnt als het gevuld is', async () => {
    open();
    await kaart('Wijzigen');
    typ('Functie onder het besluit', '');
    klik('Wijziging nakijken');
    expect(await screen.findByText('Vul een functie in van 1 tot 200 tekens.')).toBeTruthy();
    klik(TERUGZETTEN);
    expect(screen.queryByText('Vul een functie in van 1 tot 200 tekens.')).toBeNull();
  });
});

describe('een geplande wijziging intrekken', () => {
  it('na de vraag, met de dag in het verzoek', async () => {
    bff.routes[`POST ${WMO}/intrekken`] = ok({});
    open();
    await kaart('Gepland');
    klik('Wijziging van 1 januari 2027 intrekken');
    expect(await screen.findByRole('region', { name: 'Wijziging van 1 januari 2027 intrekken?' })).toBeTruthy();
    metStand({ gepland: [] });
    klik('Ja, intrekken');
    expect(await screen.findByText('De wijziging van 1 januari 2027 gaat niet door.')).toBeTruthy();
    expect(posts().map((v) => v.body)).toEqual([{ ingangsdag: '2027-01-01' }]);
    expect(screen.queryByRole('region', { name: 'Gepland' })).toBeNull();
  });

  it('staat ze niet meer gepland, dan staat dat bij de lijst', async () => {
    bff.routes[`POST ${WMO}/intrekken`] = ongeldig('geen geplande wijziging');
    open();
    await kaart('Gepland');
    klik('Wijziging van 1 januari 2027 intrekken');
    klik('Ja, intrekken');
    expect(within(await kaart('Gepland')).getByRole('alert').textContent).toBe(
      'Er is niets veranderd. Deze wijziging staat niet (meer) gepland. Vernieuw de pagina.',
    );
  });
});
