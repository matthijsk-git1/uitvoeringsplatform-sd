import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import {
  buitenHetSysteem,
  klaargezet,
  nogGeenBetaling,
  rekeningnummerGeweigerd,
  rekeningnummerOnbekend,
  teruggeboekt,
  uitgevoerd,
  vervangen,
  vrijgegeven,
} from './voorbeelden/bijstandsrekening';
import { bijstandszaakBesloten } from './voorbeelden/bijstandszaak';
import { inkomensconsulent } from './voorbeelden/ik';

// De betaling bij een aanvraag, voor de consulent (R-069 van inkomen; V-I23, V-I27). De regels toetst de API; hier wat het scherm toont en verstuurt.

const bff = gebruikNepBff();

const API = '/api/inkomen/aanvragen/IA-1';
const NUMMER = 'NL20 INGB 0001 2345 67';
const lichamen = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route).map((v) => v.body);
const open = async (betaling: object) => {
  bff.routes[`GET ${API}/betaling`] = ok(betaling);
  window.history.replaceState({}, '', '/bijstand/aanvragen/IA-1/betaling');
  render(<App />);
  await screen.findByRole('heading', { level: 2, name: 'Hoe het ervoor staat' });
};
const legVast = (nummer: string, knop = 'Vastleggen') => {
  fireEvent.change(screen.getByLabelText('Rekeningnummer (IBAN)'), { target: { value: nummer } });
  fireEvent.click(screen.getByRole('button', { name: knop }));
};

beforeEach(() => {
  bff.ingelogd(inkomensconsulent);
});

it.each([
  ['nog geen betaling', nogGeenBetaling, /Er is nog geen betaling/, true],
  ['klaargezet', klaargezet, /geeft haar vrij/, true],
  ['uitgevoerd', uitgevoerd, /Het geld is afgeschreven/, false],
  ['aangenomen', { ...uitgevoerd, stand: 'aangenomen' }, /Een ander rekeningnummer kan nu niet/, false],
  ['geweigerd om het nummer', rekeningnummerGeweigerd, /weigerde het rekeningnummer/, true],
  ['buiten het systeem betaald', buitenHetSysteem, /met een spoedbetaling, zie het afschrift/, false],
])('%s: de stand in woorden, en alleen een formulier als er iets kan', async (_wat, betaling, tekst, formulier) => {
  await open(betaling);
  expect(screen.getByText(tekst)).toBeTruthy();
  expect(screen.queryByRole('form', { name: 'Ander rekeningnummer' }) !== null).toBe(formulier);
});

describe('een ander rekeningnummer', () => {
  it('wijzigen: stuurt welk nummer er gold, en zegt vooraf dat een vrijgave vervalt', async () => {
    await open(vrijgegeven);
    expect(screen.getByText(/De betaling is al vrijgegeven; dat vervalt/)).toBeTruthy();
    bff.routes[`POST ${API}/rekeningnummer`] = ok({ ...klaargezet, rekening: 2 });
    legVast(` ${NUMMER} `);
    const melding = await screen.findByText(/^Vastgelegd: er geldt een ander rekeningnummer\. Een uitkeringsadm/);
    await waitFor(() => expect(document.activeElement?.contains(melding)).toBe(true));
    expect(lichamen(`POST ${API}/rekeningnummer`)).toEqual([{ gezien: 1, rekeningnummer: NUMMER }]);
    expect((screen.getByLabelText('Rekeningnummer (IBAN)') as HTMLInputElement).value).toBe('');
  });

  it('V-I23: na een teruggave komt er een nieuwe betaling', async () => {
    await open(teruggeboekt);
    expect(within(screen.getByRole('region', { name: 'Eerst nodig' })).getByText(/niet gekregen/)).toBeTruthy();
    expect(screen.getByText(/Klopt het oude nummer toch/)).toBeTruthy();
    bff.routes[`POST ${API}/vervangende-betaling`] = ok(vervangen);
    legVast(NUMMER, 'Nieuwe betaling klaarzetten');
    await screen.findByText(/^Er staat een nieuwe betaling klaar/);
    expect(lichamen(`POST ${API}/vervangende-betaling`)).toEqual([{ gezien: 1, rekeningnummer: NUMMER }]);
    expect(screen.queryByRole('region', { name: 'Eerst nodig' })).toBeNull();
  });

  it('zonder nummer gaat er niets weg; een nummer dat niet klopt, staat als fout bij het veld', async () => {
    await open(klaargezet);
    legVast(' ');
    expect(screen.getByText(/^Vul een rekeningnummer/)).toBeTruthy();
    expect(lichamen(`POST ${API}/rekeningnummer`)).toEqual([]);
    bff.routes[`POST ${API}/rekeningnummer`] = () => ({
      status: 422,
      lichaam: { reden: 'rekeningnummer klopt niet' },
    });
    legVast('NL21INGB0001234567');
    await screen.findByText(/Dit rekeningnummer klopt niet/);
    expect(document.activeElement).toBe(screen.getByLabelText('Rekeningnummer (IBAN)'));
  });

  it('is de betaling intussen aangeboden, dan zegt het scherm dat', async () => {
    await open(klaargezet);
    bff.routes[`POST ${API}/rekeningnummer`] = () => ({ status: 409, lichaam: { reden: 'betaling loopt al' } });
    legVast(NUMMER);
    expect((await screen.findByRole('alert')).textContent).toMatch(/De betaling is al aangeboden/);
  });
});

it('van het overzicht leidt "Eerst nodig" hierheen', async () => {
  bff.routes[`GET ${API}`] = ok({ ...bijstandszaakBesloten, rekeningnummerNodig: true });
  window.history.replaceState({}, '', '/bijstand/aanvragen/IA-1');
  render(<App />);
  expect((await screen.findByRole('link', { name: 'Naar de betaling' })).getAttribute('href')).toBe(
    '/bijstand/aanvragen/IA-1/betaling',
  );
});

it('niet aan jou toegewezen: geen tabbladen en een duidelijke melding', async () => {
  window.history.replaceState({}, '', '/bijstand/aanvragen/IA-1/betaling');
  render(<App />);
  expect((await screen.findByRole('alert')).textContent).toMatch(/niet aan jou toegewezen/);
});

it('een rekeningnummer dat nog niet bekend is, leg je voor het eerst vast (R-097)', async () => {
  bff.routes[`POST ${API}/rekeningnummer`] = ok(nogGeenBetaling);
  await open(rekeningnummerOnbekend);
  expect(screen.getByRole('form', { name: 'Rekeningnummer' })).toBeTruthy();
  expect(screen.getByText(/nog niet bekend/)).toBeTruthy();
  legVast(NUMMER);
  expect(await screen.findByText('Het rekeningnummer is vastgelegd.')).toBeTruthy();
  expect(lichamen(`POST ${API}/rekeningnummer`)).toEqual([{ gezien: 0, rekeningnummer: NUMMER }]);
});
