import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import {
  vervolgbesluitAangeboden,
  vervolgbesluitBekend,
  vervolgbesluitLeeg,
  vervolgbesluitNietBetaald,
  vervolgbesluitTeruggestuurd,
  vervolgbesluitVeranderd,
  vervolgbesluitVersturen,
} from './voorbeelden/bijstandsvervolgbesluit';
import { inkomensconsulent } from './voorbeelden/ik';

// Het besluit na een toekenning (R-068 en R-070 van inkomen; V-I8, V-I18). De regels toetst de API; hier wat het scherm toont en verstuurt.

const bff = gebruikNepBff();

const API = '/api/inkomen/aanvragen/IA-1/vervolgbesluit';
const verstuurd = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route).map((v) => v.body);
const open = async (besluit: object) => {
  bff.routes[`GET ${API}`] = ok(besluit);
  window.history.replaceState({}, '', '/bijstand/aanvragen/IA-1/vervolgbesluit');
  render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'Aanvraag 2027-000007, terugvorderen' });
};
const kies = (keuze: string) => fireEvent.click(screen.getByRole('radio', { name: keuze }));
const klik = (naam: string) => fireEvent.click(screen.getByRole('button', { name: naam }));
const motiveer = (tekst: string) => fireEvent.change(screen.getByLabelText('Motivering'), { target: { value: tekst } });

beforeEach(() => {
  bff.ingelogd(inkomensconsulent);
});

it('V-I18: het scherm kiest niets; terugvorderen met een lager bedrag, meteen ter vaststelling', async () => {
  await open(vervolgbesluitLeeg);
  expect(screen.getAllByRole('radio').some((r) => (r as HTMLInputElement).checked)).toBe(false);
  klik('Ter vaststelling aanbieden');
  expect(screen.getByText('Kies of de gemeente terugvordert.')).toBeTruthy();
  kies('De gemeente vordert terug');
  expect(screen.getByText(/^Hoogstens € 228,00/)).toBeTruthy();
  klik('Ter vaststelling aanbieden');
  expect(screen.getByText(/^Vul een bedrag in/)).toBeTruthy();
  expect(screen.getByText(/^Schrijf waarom de gemeente/)).toBeTruthy();
  expect(verstuurd(`PUT ${API}`)).toEqual([]);

  bff.routes[`PUT ${API}`] = ok(vervolgbesluitAangeboden);
  fireEvent.change(screen.getByLabelText('Bedrag dat de inwoner terugbetaalt'), { target: { value: '150' } });
  motiveer(' Synthetische weging. ');
  klik('Ter vaststelling aanbieden');
  await screen.findByText('Het besluit is aangeboden. Een ander stelt het vast.');
  expect(verstuurd(`PUT ${API}`)).toEqual([
    { volgnummer: 2, versie: 0, feit: 6, bedrag: 15_000, motivering: 'Synthetische weging.', aanbieden: true },
  ]);
  expect(screen.getByRole('article')).toBeTruthy();
});

it('ervan afzien: een concept zonder bedrag', async () => {
  await open(vervolgbesluitAangeboden);
  expect((screen.getByLabelText('Bedrag dat de inwoner terugbetaalt') as HTMLInputElement).value).toBe('150,00');
  kies('De gemeente ziet ervan af');
  expect(screen.queryByLabelText('Bedrag dat de inwoner terugbetaalt')).toBeNull();
  motiveer('Synthetisch: dringende redenen.');
  bff.routes[`PUT ${API}`] = ok({ ...vervolgbesluitAangeboden, stand: 'concept', versie: 2 });
  klik('Concept opslaan');
  await screen.findByText('Het concept is opgeslagen als versie 2.');
  expect(verstuurd(`PUT ${API}`)).toEqual([
    {
      volgnummer: 2,
      versie: 1,
      feit: 6,
      bedrag: null,
      motivering: 'Synthetisch: dringende redenen.',
      aanbieden: false,
    },
  ]);
});

it('een te hoog bedrag weigert de API, bij het veld', async () => {
  await open(vervolgbesluitAangeboden);
  bff.routes[`PUT ${API}`] = () => ({ status: 422, lichaam: { reden: 'bedrag past niet' } });
  klik('Concept opslaan');
  await screen.findByText(/^Kies een bedrag boven nul/);
  expect(document.activeElement).toBe(screen.getByLabelText('Bedrag dat de inwoner terugbetaalt'));
});

it.each([
  ['teruggestuurd', vervolgbesluitTeruggestuurd, /schrijf ook wat de inwoner zelf zei/],
  ['er veranderde iets', vervolgbesluitVeranderd, /Kijk na of je keuze/],
  ['wie ondertekent is gewijzigd', { ...vervolgbesluitAangeboden, inrichtingVeranderd: true }, /wie besluiten onder/],
  ['geen ondertekening', { ...vervolgbesluitLeeg, ingesteld: false }, /geen functie of mandaatbesluit/],
  ['al aangeboden', vervolgbesluitAangeboden, /Een ander stelt het vast/],
  ['eerst laten reageren', vervolgbesluitLeeg, /Schrijf in de motivering wat de inwoner zei/],
])('eerst nodig: %s', async (_wat, besluit, tekst) => {
  await open(besluit);
  expect(within(screen.getByRole('region', { name: 'Eerst nodig' })).getByText(tekst)).toBeTruthy();
});

it('zonder uitgevoerde betaling is er nu geen besluit', async () => {
  await open(vervolgbesluitNietBetaald);
  expect(screen.getByText(/heeft het geld van de toekenning nog niet/)).toBeTruthy();
  expect(screen.queryByRole('form')).toBeNull();
});

it('per post versturen, en daarna staat het besluit er met de brief', async () => {
  await open(vervolgbesluitVersturen);
  expect(screen.getByRole('article')).toBeTruthy();
  bff.routes[`POST ${API}/verzending`] = ok(vervolgbesluitBekend);
  fireEvent.change(screen.getByLabelText('Dag waarop de brief is verstuurd'), { target: { value: '2027-05-14' } });
  klik('Verzending vastleggen');
  klik('Ja, het besluit is verstuurd');
  const melding = await screen.findByText(/^Vastgelegd: het besluit is verstuurd op 14 mei 2027/);
  await waitFor(() => expect(document.activeElement?.contains(melding)).toBe(true));
  expect(verstuurd(`POST ${API}/verzending`)).toEqual([{ volgnummer: 2, dag: '2027-05-14' }]);
  expect(screen.getByText('Er is nu niets meer terug te vorderen.')).toBeTruthy();
  expect(screen.getByText('25 juni 2027')).toBeTruthy();
  expect(screen.getByText('De brief met kenmerk B-2027-000019')).toBeTruthy();
});

it('V-I33: ook van een later besluit is de dag van verzending te verbeteren, met het nummer van dat besluit', async () => {
  await open(vervolgbesluitBekend);
  bff.routes[`POST ${API}/verzending/verbeteren`] = ok(vervolgbesluitBekend);
  klik('Dag van verzending verbeteren');
  fireEvent.change(screen.getByLabelText('Dag waarop de brief echt is verstuurd'), { target: { value: '2027-05-13' } });
  fireEvent.change(screen.getByLabelText('Waar blijkt dat uit?'), { target: { value: 'Synthetisch' } });
  klik('Dag verbeteren');
  klik('Ja, verbeter de dag');
  expect(await screen.findByText('Verbeterd: het besluit is verstuurd op 13 mei 2027.')).toBeTruthy();
  expect(verstuurd(`POST ${API}/verzending/verbeteren`)).toEqual([
    { volgnummer: 2, dag: '2027-05-13', reden: 'Synthetisch' },
  ]);
});

it('een eerdere brief gaat niet mee op papier zolang er een nieuwe brief klaarstaat', async () => {
  const [eerder] = vervolgbesluitBekend.eerder;
  if (!eerder) throw new Error('Voorbeeld zonder eerder besluit');
  await open({
    ...vervolgbesluitVersturen,
    volgnummer: 3,
    tekst: { ...eerder.tekst, kenmerk: 'B-2027-000023' },
    eerder: [eerder],
  });
  fireEvent.click(screen.getByText('De brief met kenmerk B-2027-000019'));
  // Alles buiten `.besluitbrief` valt bij het afdrukken weg (besluitbrief.css).
  const opPapier = [...document.querySelectorAll('.besluitbrief')].map((brief) => brief.textContent);
  expect(opPapier).toEqual([expect.stringContaining('B-2027-000023')]);
  expect(document.querySelector('.besluitbrief-ter-naslag')?.textContent).toContain('B-2027-000019');
});

it('niet aan jou toegewezen', async () => {
  window.history.replaceState({}, '', '/bijstand/aanvragen/IA-1/vervolgbesluit');
  render(<App />);
  expect((await screen.findByRole('alert')).textContent).toMatch(/niet aan jou toegewezen/);
});
