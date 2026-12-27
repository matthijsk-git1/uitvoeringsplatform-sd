import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { keesVrijgegeven, miraBetaald, noraVrijgegeven, samOpnieuw } from './voorbeelden/betaling';
import { betalenStaatStil, betalingen, geenBetalingen } from './voorbeelden/bijstandsbetalingen';
import { uitkeringsadministrateur } from './voorbeelden/ik';

// De betalingen van bijzondere bijstand (R-069 van inkomen, ADR-0049). De regels toetst de API; hier wat de uitkeringsadministrateur ziet en verstuurt.

const bff = gebruikNepBff();

const LIJST = 'GET /api/inkomen/betalingen';
const post = (betaling: { kenmerk: string }, handeling: string) =>
  `POST /api/inkomen/betalingen/${betaling.kenmerk}/${handeling}`;
const geweigerd =
  (status: number, reden: string): Route =>
  () => ({ status, lichaam: { message: 'Geweigerd', statusCode: status, reden } });
const lichamen = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route).map((v) => v.body);
const plat = (tekst: string | null | undefined) => (tekst ?? '').replace(/\s/g, ' ');

const open = async (lijst: object = betalingen, pad = '/bijstand/betalingen') => {
  bff.routes[LIJST] = ok(lijst);
  window.history.replaceState({}, '', pad);
  render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'Betalingen bijzondere bijstand' });
};
const klik = (naam: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: naam }));
const rij = (naam: string) => screen.getByText(`${naam} Synthetisch`).closest('tr')!;

beforeEach(() => {
  bff.ingelogd(uitkeringsadministrateur);
});

describe('de lijst', () => {
  it('is het startscherm van de uitkeringsadministrateur, en zegt niet waarvoor een betaling is', async () => {
    await open(betalingen, '/');
    const tabel = await screen.findByRole('table', { name: /^Betalingen van bijzondere bijstand/ });
    expect(plat(rij('Kees').textContent)).toMatch(
      /NL91 ABNA 0417 1643 00.*€ 196,00.*8 maart 2027.*dringend.*klaargezet/,
    );
    expect(tabel.textContent).not.toMatch(/advocaat|toevoeging|2027-0000/);
    expect(plat(screen.getByText(/^8 betalingen, samen/).textContent)).toBe(
      '8 betalingen, samen € 919,76, eerst wat het eerst betaald moet zijn',
    );
    expect(screen.getByText(/bijstand betalen/)).toBeTruthy();
    const links = within(screen.getByRole('navigation', { name: 'Werkplek' })).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['Betalingen', 'Aansluiting']);
  });

  it('een knop staat er alleen als deze administrateur aan zet is', async () => {
    await open();
    await screen.findByRole('table');
    const knop = (naam: string) => within(rij(naam)).queryByRole('button')?.textContent ?? null;
    expect(['Nora', 'Sam', 'Mira', 'Tom', 'Lies', 'Piet'].map(knop)).toEqual([
      'Vrijgeven',
      'Opnieuw laten aanbieden',
      'Buiten het systeem betaald',
      null,
      null,
      null,
    ]);
    expect(rij('Lies').textContent).toMatch(/Je werkte zelf aan de toekenning/);
    expect(rij('Tom').textContent).toMatch(/Wacht op een ander rekeningnummer/);
  });

  it('filtert op wat er nodig is en zoekt op naam; wissen brengt alles terug', async () => {
    await open();
    await screen.findByRole('table');
    fireEvent.change(screen.getByRole('combobox', { name: 'Wat er nodig is' }), { target: { value: 'afhandelen' } });
    expect(screen.queryByText('Nora Synthetisch')).toBeNull();
    expect(screen.getByText(/^1 van 8 betalingen/)).toBeTruthy();
    klik('Alles wissen');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'nora' } });
    expect(screen.getAllByText(/ Synthetisch$/)).toHaveLength(1);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'niemand' } });
    expect(screen.getByText(/^Geen betalingen met deze filters/)).toBeTruthy();
    expect(lichamen(LIJST)).toHaveLength(1);
  });

  it('zegt het als er niets open staat, en als de lijst niet komt', async () => {
    await open(geenBetalingen);
    expect(await screen.findByText('Er zijn geen open betalingen.')).toBeTruthy();
  });

  it('een storing geeft een melding', async () => {
    bff.routes[LIJST] = () => ({ status: 500 });
    window.history.replaceState({}, '', '/bijstand/betalingen');
    render(<App />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/konden niet worden opgehaald/);
  });

  it('staat het betalen stil, dan wijst het scherm naar het nagaan', async () => {
    await open(betalenStaatStil);
    expect((await screen.findByRole('link', { name: 'Naar het nagaan' })).getAttribute('href')).toBe(
      '/bijstand/betaalstop',
    );
  });
});

describe('vrijgeven (V-I11)', () => {
  it('vraagt een bevestiging, stuurt het rekeningnummer dat op het scherm staat, en haalt de lijst niet opnieuw op', async () => {
    await open();
    await screen.findByRole('table');
    bff.routes[post(noraVrijgegeven, 'vrijgeven')] = ok(noraVrijgegeven);
    klik(/^Vrijgeven: Nora/);
    expect(plat(screen.getByRole('heading', { level: 3 }).textContent)).toBe('€ 49,96 aan Nora Synthetisch vrijgeven?');
    expect(lichamen(post(noraVrijgegeven, 'vrijgeven'))).toEqual([]);
    klik('Ja, vrijgeven');
    const melding = await screen.findByText(/^Vrijgegeven: /);
    await waitFor(() => expect(document.activeElement?.contains(melding)).toBe(true));
    expect(lichamen(post(noraVrijgegeven, 'vrijgeven'))).toEqual([{ rekening: 1 }]);
    expect(rij('Nora').textContent).toMatch(/vrijgegeven/);
    expect(lichamen(LIJST)).toHaveLength(1);
  });

  it('ging er al iets naar dit rekeningnummer zonder besluit, dan waarschuwt het scherm', async () => {
    await open();
    await screen.findByRole('table');
    klik(/^Vrijgeven: Olga/);
    expect(screen.getByText(/niet twee keer krijgt/)).toBeTruthy();
    klik('Annuleren');
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Vrijgeven'));
  });

  it('is er intussen een ander rekeningnummer, dan blijft de betaling staan en zegt het scherm waarom', async () => {
    await open();
    await screen.findByRole('table');
    bff.routes[post(noraVrijgegeven, 'vrijgeven')] = geweigerd(409, 'rekeningnummer veranderd');
    klik(/^Vrijgeven: Nora/);
    klik('Ja, vrijgeven');
    expect((await screen.findByRole('alert')).textContent).toMatch(/Er is intussen een ander rekeningnummer/);
    expect(rij('Nora').textContent).toMatch(/klaargezet/);
  });

  it('samen vrijgeven: alleen wat deze administrateur mag, en niet waar al iets zonder besluit naartoe ging', async () => {
    await open();
    await screen.findByRole('table');
    for (const b of [keesVrijgegeven, noraVrijgegeven]) bff.routes[post(b, 'vrijgeven')] = ok(b);
    klik('2 betalingen samen vrijgeven');
    expect(plat(screen.getByRole('heading', { level: 3 }).textContent)).toBe('2 betalingen vrijgeven, samen € 245,96?');
    expect(screen.getByText(/aan Kees Synthetisch, Nora Synthetisch\./)).toBeTruthy();
    klik('Ja, vrijgeven');
    expect(plat((await screen.findByText(/^2 betalingen vrijgegeven/)).textContent)).toBe(
      '2 betalingen vrijgegeven, samen € 245,96.',
    );
    expect(screen.queryByRole('button', { name: /samen vrijgeven/ })).toBeNull();
  });

  it('samen vrijgeven: lukt er een niet, dan gaat de rest door en zegt het scherm welke', async () => {
    await open();
    await screen.findByRole('table');
    bff.routes[post(keesVrijgegeven, 'vrijgeven')] = geweigerd(409, 'al vrijgegeven');
    bff.routes[post(noraVrijgegeven, 'vrijgeven')] = ok(noraVrijgegeven);
    klik('2 betalingen samen vrijgeven');
    klik('Ja, vrijgeven');
    expect((await screen.findByRole('alert')).textContent).toBe(
      '1 van 2 betalingen vrijgegeven. De betaling aan Kees Synthetisch is niet vrijgegeven. De betaling is al vrijgegeven.',
    );
  });

  it('samen vrijgeven: komt er geen duidelijk antwoord, dan stopt het', async () => {
    await open();
    await screen.findByRole('table');
    bff.routes[post(keesVrijgegeven, 'vrijgeven')] = () => ({ status: 504 });
    klik('2 betalingen samen vrijgeven');
    klik('Ja, vrijgeven');
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /^0 van 2 betalingen vrijgegeven\. Het is niet zeker/,
    );
    expect(lichamen(post(noraVrijgegeven, 'vrijgeven'))).toEqual([]);
  });
});

it('V-I9: opnieuw laten aanbieden stuurt de poging die op het scherm staat', async () => {
  await open();
  await screen.findByRole('table');
  bff.routes[post(samOpnieuw, 'opnieuw-aanbieden')] = ok(samOpnieuw);
  klik(/^Opnieuw laten aanbieden: Sam/);
  expect(screen.getByText(/Dit kan vanaf 2 maart 2027/)).toBeTruthy();
  klik('Ja, opnieuw aanbieden');
  await screen.findByText(/nog één keer aan/);
  expect(lichamen(post(samOpnieuw, 'opnieuw-aanbieden'))).toEqual([{ poging: 1 }]);
  expect(within(rij('Sam')).queryByRole('button')).toBeNull();
});

describe('buiten het systeem betaald (V-I29)', () => {
  const AFHANDELEN = post(miraBetaald, 'buiten-het-systeem-betaald');
  const formulier = () => screen.getByRole('form', { name: 'Buiten het systeem betaald' });
  const vul = (label: string, waarde: string) =>
    fireEvent.change(within(formulier()).getByLabelText(label), { target: { value: waarde } });

  it('vraagt een dag en een toelichting; daarna staat de betaling niet meer in de lijst', async () => {
    await open();
    await screen.findByRole('table');
    bff.routes[AFHANDELEN] = ok(miraBetaald);
    klik(/^Buiten het systeem betaald: Mira/);
    klik('Vastleggen');
    expect(within(formulier()).getByText('Schrijf hoe er is betaald.')).toBeTruthy();
    expect(lichamen(AFHANDELEN)).toEqual([]);
    vul('Dag waarop de gemeente betaalde', '2027-03-02');
    vul('Toelichting', ' Synthetisch: met een spoedbetaling. ');
    klik('Vastleggen');
    await screen.findByText(/^Vastgelegd: /);
    expect(lichamen(AFHANDELEN)).toEqual([
      { betaaldOp: '2027-03-02', toelichting: 'Synthetisch: met een spoedbetaling.' },
    ]);
    expect(screen.queryByText('Mira Synthetisch')).toBeNull();
  });

  it.each([
    ['datum in de toekomst', /toekomst/],
    ['betaald vóór het besluit', /vóór de bekendmaking/],
  ])('weigert de API de dag (%s), dan staat dat bij de dag', async (reden, tekst) => {
    await open();
    await screen.findByRole('table');
    bff.routes[AFHANDELEN] = geweigerd(422, reden);
    klik(/^Buiten het systeem betaald: Mira/);
    vul('Dag waarop de gemeente betaalde', '2027-03-02');
    vul('Toelichting', 'Synthetisch.');
    klik('Vastleggen');
    await within(formulier()).findByText(tekst);
    await waitFor(() =>
      expect(document.activeElement).toBe(within(formulier()).getByLabelText('Dag waarop de gemeente betaalde')),
    );
  });
});
