import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import {
  dossierGesloten,
  dossierMetVordering,
  dossierNogOpen,
  dossierTeSluiten,
  dossierZonderCategorie,
} from './voorbeelden/bijstandsdossier';
import { bijstandswerkvoorraad } from './voorbeelden/bijstandswerkvoorraad';
import { bijstandszaakBesloten } from './voorbeelden/bijstandszaak';
import { geslotenBijIlona, geslotenBijIvo } from './voorbeelden/gesloten-dossier';
import { inkomensconsulent, inkomensteamleider } from './voorbeelden/ik';
import { naarIlona } from './voorbeelden/inkomen-toegewezen';
import { inkomensteams } from './voorbeelden/inkomensteams';

// Een dossier sluiten en terugvinden (R-071 van inkomen, ADR-0047; V-I15). Of het mag, toetst de API; hier wat het scherm toont en verstuurt.

const bff = gebruikNepBff();

const DOSSIER = 'GET /api/inkomen/aanvragen/IA-1/dossier';
const SLUITEN = 'POST /api/inkomen/aanvragen/IA-1/sluiting';
const ZOEKEN = 'GET /api/inkomen/gesloten-dossiers/2027-000007';
const TOEWIJZEN = 'POST /api/inkomen/aanvragen/IA-1/toewijzen';
const ADRES = '/bijstand/aanvragen/IA-1/dossier';

const open = (adres: string) => {
  window.history.replaceState({}, '', adres);
  render(<App />);
};
const openDossier = async (dossier: object) => {
  bff.routes[DOSSIER] = ok(dossier);
  open(ADRES);
  await screen.findByRole('heading', { level: 2, name: /^(Dossier sluiten|Gesloten dossier)$/ });
};
const gevraagd = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route);
const klik = (naam: string) => fireEvent.click(screen.getByRole('button', { name: naam }));
const bij = (naam: string) => screen.getByText(naam).nextElementSibling?.textContent;
const zoek = async (nummer: string) => {
  fireEvent.change(await screen.findByLabelText('Zaaknummer van het gesloten dossier'), { target: { value: nummer } });
  klik('Zoeken');
};

beforeEach(() => {
  bff.ingelogd(inkomensconsulent);
});

describe('het dossier sluiten', () => {
  it('staat er nog iets open, dan is er geen knop, en leidt elk punt naar de plek waar het af kan', async () => {
    await openDossier(dossierNogOpen);
    expect(screen.queryByRole('button', { name: 'Dossier sluiten' })).toBeNull();
    const href = (naam: string) => screen.getByRole('link', { name: naam }).getAttribute('href');
    expect(href('Naar het besluit')).toBe('/bijstand/aanvragen/IA-1/besluit');
    expect(href('Naar de betaling')).toBe('/bijstand/aanvragen/IA-1/betaling');
    expect(href('Naar de wijziging')).toBe('/bijstand/aanvragen/IA-1/vervolg');
    expect(screen.getByText(/nog niet verstuurd\. Dat doet het systeem/)).toBeTruthy();
  });

  it('pas na een bevestiging, zonder iets in het bericht, en daarna staat er hoe lang het blijft', async () => {
    await openDossier(dossierTeSluiten);
    expect(bij('Bezwaar kan tot en met')).toBe('3 mei 2027');
    klik('Dossier sluiten');
    expect(gevraagd(SLUITEN)).toEqual([]);
    bff.routes[SLUITEN] = ok(dossierGesloten);
    klik('Ja, dossier sluiten');
    const bericht = await screen.findByText(/^Het dossier is gesloten\. Het staat niet meer in je werkvoorraad/);
    await waitFor(() => expect(document.activeElement?.contains(bericht)).toBe(true));
    expect(gevraagd(SLUITEN).map((v) => v.body)).toEqual([undefined]);
    expect(bij('Bewaartermijn')).toBe('10 jaar');
    expect(bij('Vroegste dag van vernietigen')).toBe('22 april 2037');
    expect(screen.queryByRole('button', { name: 'Dossier sluiten' })).toBeNull();
  });

  it('annuleren zet de focus terug op de knop', async () => {
    await openDossier(dossierTeSluiten);
    klik('Dossier sluiten');
    klik('Annuleren');
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Dossier sluiten'));
    expect(gevraagd(SLUITEN)).toEqual([]);
  });

  it('kwam er intussen iets bij, dan zegt het scherm dat er niets is gesloten', async () => {
    await openDossier(dossierTeSluiten);
    bff.routes[SLUITEN] = () => ({ status: 409, lichaam: { message: 'Conflict', statusCode: 409 } });
    klik('Dossier sluiten');
    klik('Ja, dossier sluiten');
    expect((await screen.findByRole('alert')).textContent).toMatch(/Het dossier is niet gesloten/);
    expect(screen.getByRole('button', { name: 'Dossier sluiten' })).toBeTruthy();
  });

  it('een vordering houdt het dossier vast, ook na de bewaartermijn', async () => {
    await openDossier(dossierMetVordering);
    expect(screen.getByText('Er is teruggevorderd.')).toBeTruthy();
  });

  it('zonder ingerichte bewaartermijn staat er geen dag', async () => {
    await openDossier(dossierZonderCategorie);
    expect(screen.getByText(/^Geen categorie/)).toBeTruthy();
    expect(screen.queryByText('Vroegste dag van vernietigen')).toBeNull();
  });

  it('niet aan jou toegewezen', async () => {
    open(ADRES);
    expect((await screen.findByRole('alert')).textContent).toMatch(/niet aan jou toegewezen/);
  });

  it('het overzicht zegt dat het dossier gesloten is', async () => {
    bff.routes['GET /api/inkomen/aanvragen/IA-1'] = ok({
      ...bijstandszaakBesloten,
      geslotenOp: '2027-04-22T09:30:00.000Z',
    });
    open('/bijstand/aanvragen/IA-1');
    expect(await screen.findByText(/^Het dossier is gesloten op 22 april 2027/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Dossier' }).getAttribute('href')).toBe(ADRES);
  });
});

describe('een gesloten dossier terugvinden op zaaknummer', () => {
  it('de consulent opent het van daaruit', async () => {
    bff.routes['GET /api/inkomen/werkvoorraad'] = ok(bijstandswerkvoorraad);
    bff.routes[ZOEKEN] = ok(geslotenBijIvo);
    open('/bijstand');
    await zoek(' 2027-000007 ');
    expect((await screen.findByRole('link', { name: 'Dossier 2027-000007 openen' })).getAttribute('href')).toBe(ADRES);
    expect(screen.getByText(/^Dossier 2027-000007 is gesloten op 22 april 2027/)).toBeTruthy();
  });

  it('niets gevonden zegt niet waarom, en zonder nummer gaat er geen vraag naar de API', async () => {
    bff.routes['GET /api/inkomen/werkvoorraad'] = ok(bijstandswerkvoorraad);
    open('/bijstand');
    await zoek(' ');
    expect(screen.getByText('Vul een zaaknummer in.')).toBeTruthy();
    expect(bff.verzoeken.filter((v) => v.pad.includes('gesloten-dossiers'))).toEqual([]);
    await zoek('2027-000099');
    expect(await screen.findByText(/^Er is voor jou geen gesloten dossier met nummer 2027-000099/)).toBeTruthy();
    expect(screen.queryByText('Vul een zaaknummer in.')).toBeNull();
  });

  it('de teamleider geeft het met een reden aan een andere consulent, en ziet daarna bij wie het ligt', async () => {
    bff.ingelogd(inkomensteamleider);
    bff.routes['GET /api/inkomen/teams'] = ok(inkomensteams);
    bff.routes[ZOEKEN] = ok(geslotenBijIvo);
    bff.routes[TOEWIJZEN] = ok(naarIlona);
    open('/bijstand/team');
    await zoek('2027-000007');
    expect(await screen.findByText('Ligt bij: Ivo Synthetisch.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /openen$/ })).toBeNull();
    klik('Aan een ander geven');
    const formulier = within(screen.getByRole('form', { name: 'Aanvraag 2027-000007 herverdelen' }));
    fireEvent.change(formulier.getByLabelText('Consulent'), { target: { value: 'I-2' } });
    fireEvent.change(formulier.getByLabelText(/^Reden/), { target: { value: 'uitval' } });
    expect(formulier.getByText(/Geef de consulent het zaaknummer door/)).toBeTruthy();
    bff.routes[ZOEKEN] = ok(geslotenBijIlona);
    fireEvent.click(formulier.getByRole('button', { name: 'Bevestigen' }));
    expect(await screen.findByText('Aanvraag 2027-000007 is toegewezen aan Ilona Synthetisch.')).toBeTruthy();
    expect(screen.getByText('Ligt bij: Ilona Synthetisch.')).toBeTruthy();
    expect(gevraagd(TOEWIJZEN)).toHaveLength(1);
  });

  it('lag het intussen bij een ander, dan staat er bij wie', async () => {
    bff.ingelogd(inkomensteamleider);
    bff.routes['GET /api/inkomen/teams'] = ok(inkomensteams);
    bff.routes[ZOEKEN] = ok(geslotenBijIvo);
    bff.routes[TOEWIJZEN] = () => ({ status: 409, lichaam: { message: 'Conflict', statusCode: 409 } });
    open('/bijstand/team');
    await zoek('2027-000007');
    await screen.findByText('Ligt bij: Ivo Synthetisch.');
    klik('Aan een ander geven');
    const formulier = within(screen.getByRole('form', { name: 'Aanvraag 2027-000007 herverdelen' }));
    fireEvent.change(formulier.getByLabelText('Consulent'), { target: { value: 'I-2' } });
    fireEvent.change(formulier.getByLabelText(/^Reden/), { target: { value: 'uitval' } });
    bff.routes[ZOEKEN] = ok(geslotenBijIlona);
    fireEvent.click(formulier.getByRole('button', { name: 'Bevestigen' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Huidige toewijzing: Ilona Synthetisch/);
  });
});
