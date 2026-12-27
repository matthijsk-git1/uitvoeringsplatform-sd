import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import {
  allesNagegaan,
  betalenLoopt,
  nogKoppelen,
  nogNagaan,
  nogNietBekend,
  nogNietVergeleken,
} from './voorbeelden/betaalstop';
import { uitkeringsadministrateur } from './voorbeelden/ik';

// Het betalen na een herstel uit een back-up (R-069 van inkomen, ADR-0049, V-I20 en V-I21). De regels toetst de API.

const bff = gebruikNepBff();

const STOP = 'GET /api/inkomen/betaalstop';
const HERVAT = 'POST /api/inkomen/betaalstop/BS-1/hervatten';
const kenmerk = (letter: string) => `0a1b2c3d00004000800000000000000${letter}`;
const NAGEGAAN = `POST /api/inkomen/betaalstop/BS-1/betalingen/${kenmerk('b')}/nagegaan`;
const KOPPEL = `POST /api/inkomen/betaalstop/BS-1/gevonden/${kenmerk('c')}`;
const gedaan: Route = () => ({ status: 204 });
const lichamen = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route).map((v) => v.body);

const open = async (stop: object) => {
  bff.routes[STOP] = ok(stop);
  window.history.replaceState({}, '', '/bijstand/betaalstop');
  render(<App />);
  await screen.findByRole('heading', { level: 2, name: 'Hoe het ervoor staat' });
};
const klik = (naam: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: naam }));
const hervatknop = () => screen.queryByRole('button', { name: 'Betalen weer aanzetten' });

beforeEach(() => {
  bff.ingelogd(uitkeringsadministrateur);
});

it('loopt het betalen, dan is er niets te doen', async () => {
  await open(betalenLoopt);
  expect(screen.getByText('Het betalen loopt. Er is niets na te gaan.')).toBeTruthy();
});

it.each([
  ['nog niet bekend', nogNietBekend, /Vernieuw de pagina over een paar minuten/],
  ['nog niet vergeleken', nogNietVergeleken, /vraagt elke open betaling na/],
  ['nog koppelen', nogKoppelen, /bij welke aanvraag ze hoort/],
  ['nog nagaan', nogNagaan, /waarvan het besluit er niet meer is/],
])('%s: het betalen kan nog niet aan, en het scherm zegt waarom', async (_wat, stop, tekst) => {
  await open(stop);
  expect(within(screen.getByRole('region', { name: 'Eerst nodig' })).getByText(tekst)).toBeTruthy();
  expect(hervatknop()).toBeNull();
});

it('V-I20: een betaling zonder besluit nagaan, en daarna het betalen weer aanzetten', async () => {
  await open(nogNagaan);
  bff.routes[NAGEGAAN] = gedaan;
  klik(/^Nagegaan: Kees/);
  expect(screen.getByText(/zodat er niet twee keer wordt betaald/)).toBeTruthy();
  bff.routes[STOP] = ok(allesNagegaan);
  klik('Ja, ik ging haar na');
  await screen.findByText('Vastgelegd: je ging de betaling aan Kees Synthetisch na.');
  expect(lichamen(NAGEGAAN)).toHaveLength(1);
  expect(screen.getByText('is er niet meer, nagegaan')).toBeTruthy();

  bff.routes[HERVAT] = gedaan;
  klik('Betalen weer aanzetten');
  bff.routes[STOP] = ok(betalenLoopt);
  klik('Ja, weer aanzetten');
  const melding = await screen.findByText('Het betalen staat weer aan.');
  await waitFor(() => expect(document.activeElement?.contains(melding)).toBe(true));
  expect(lichamen(HERVAT)).toHaveLength(1);
});

it('weigert de API het hervatten, dan zegt het scherm waarom', async () => {
  await open(allesNagegaan);
  bff.routes[HERVAT] = () => ({ status: 409, lichaam: { reden: 'betalen staat niet stil' } });
  klik('Betalen weer aanzetten');
  klik('Ja, weer aanzetten');
  expect((await screen.findByRole('alert')).textContent).toMatch(/Het betalen staat niet meer stil/);
});

describe('V-I21: een gevonden betaling bij een aanvraag zetten', () => {
  const formulier = () => screen.getByRole('form', { name: 'Aanvraag kiezen' });
  const kies = (naam: string | RegExp) => fireEvent.click(within(formulier()).getByRole('radio', { name: naam }));

  beforeEach(async () => {
    await open(nogKoppelen);
    bff.routes[KOPPEL] = gedaan;
    klik(/^Aanvraag kiezen: Kees/);
  });

  it('een aanvraag met hetzelfde rekeningnummer', async () => {
    klik('Vastleggen');
    expect(within(formulier()).getByText('Kies waar deze betaling bij hoort.')).toBeTruthy();
    kies('Aanvraag 2027-000012, ontvangen op 8 februari 2027');
    klik('Vastleggen');
    await screen.findByText('De betaling aan Kees Synthetisch hoort bij aanvraag 2027-000012.');
    expect(lichamen(KOPPEL)).toEqual([{ zaaknummer: '2027-000012' }]);
  });

  it('een ander zaaknummer, dat de API niet kent', async () => {
    bff.routes[KOPPEL] = () => ({ status: 409, lichaam: { reden: 'zaaknummer onbekend' } });
    kies('Een aanvraag met een ander nummer');
    klik('Vastleggen');
    expect(within(formulier()).getByText('Vul het zaaknummer in.')).toBeTruthy();
    fireEvent.change(within(formulier()).getByLabelText('Zaaknummer'), { target: { value: ' 2027-999999 ' } });
    klik('Vastleggen');
    expect((await screen.findByRole('alert')).textContent).toMatch(/Er is geen aanvraag met dit zaaknummer/);
    expect(lichamen(KOPPEL)).toEqual([{ zaaknummer: '2027-999999' }]);
  });

  it('de aanvraag is er niet meer', async () => {
    kies('De aanvraag is er niet meer');
    klik('Vastleggen');
    await screen.findByText(/is er geen aanvraag meer/);
    expect(lichamen(KOPPEL)).toEqual([{ zaaknummer: null }]);
  });
});
