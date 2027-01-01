import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff } from './test/nep-bff';
import { bijstandsformulier, geenBijstandsformulier } from './voorbeelden/bijstandsformulier';
import {
  eigenBijstandsaanvragen,
  eigenBijstandsaanvragenDieWachten,
  eigenBijstandsaanvragenMetBesluit,
  geenBijstandsaanvragen,
} from './voorbeelden/eigen-bijstandsaanvragen';
import { eigenMeldingen, geenMeldingen, metOudeMelding } from './voorbeelden/eigen-meldingen';
import {
  eigenJeugdaanvragen,
  eigenJeugdaanvragenIngetrokken,
  eigenJeugdaanvragenMetBesluit,
  eigenJeugdaanvragenWachtOpAanvulling,
  geenJeugdaanvragen,
} from './voorbeelden/eigen-jeugdaanvragen';

// Mijn zaken (`/`): de eigen meldingen.

const bff = gebruikNepBff();

describe('mijn zaken (P3)', () => {
  beforeEach(() => bff.ingelogd());

  it('de eigen meldingen met status en uiterste datum, en een link naar melden', async () => {
    bff.routes['GET /api/portaal/meldingen'] = () => ({ status: 200, lichaam: eigenMeldingen });
    render(<App />);

    const lijst = await screen.findByRole('list', { name: 'Uw meldingen' });
    const links = within(lijst).getAllByRole('link');
    expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['Melding van 7 november 2026', '/meldingen/M-2'],
      ['Melding van 20 oktober 2026', '/meldingen/M-1'],
    ]);
    for (const { zaaknummer } of eigenMeldingen) expect(within(lijst).getByText(zaaknummer)).toBeTruthy();
    expect(within(lijst).getByText('in behandeling')).toBeTruthy();
    expect(within(lijst).getByText('1 december 2026')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Een nieuwe melding doen' }).getAttribute('href')).toBe('/melden');
  });

  it('nog geen meldingen', async () => {
    bff.routes['GET /api/portaal/meldingen'] = () => ({ status: 200, lichaam: geenMeldingen });
    render(<App />);

    expect(await screen.findByText('U heeft nog geen meldingen.')).toBeTruthy();
  });

  it('een oude melding zonder te bepalen termijn: "onbekend", en de andere blijven staan (#505)', async () => {
    bff.routes['GET /api/portaal/meldingen'] = () => ({ status: 200, lichaam: metOudeMelding });
    render(<App />);

    const lijst = await screen.findByRole('list', { name: 'Uw meldingen' });
    expect(within(lijst).getByRole('link', { name: 'Melding van 3 mei 2010' })).toBeTruthy();
    expect(within(lijst).getByText('onbekend')).toBeTruthy();
    expect(within(lijst).getByText('1 december 2026')).toBeTruthy();
  });
});

describe('jeugdhulp voor uw kind, op Mijn zaken (R-039)', () => {
  beforeEach(() => {
    bff.ingelogd();
    bff.routes['GET /api/portaal/meldingen'] = () => ({ status: 200, lichaam: eigenMeldingen });
  });

  it('de aanvragen naast de Wmo-meldingen, met de uiterste datum en een link naar aanvragen', async () => {
    bff.routes['GET /api/portaal/jeugd/aanvragen'] = () => ({ status: 200, lichaam: eigenJeugdaanvragen });
    render(<App />);

    const deel = await screen.findByRole('region', { name: 'Jeugdhulp voor uw kind' });
    const lijst = await within(deel).findByRole('list', { name: 'Uw aanvragen voor jeugdhulp' });
    expect(
      within(lijst).getByRole('link', { name: 'Aanvraag voor Kyona van 16 november 2026' }).getAttribute('href'),
    ).toBe('/jeugd/aanvragen/JA-1');
    for (const { zaaknummer } of eigenJeugdaanvragen) expect(within(lijst).getByText(zaaknummer)).toBeTruthy();
    expect(within(lijst).getByText('11 januari 2027')).toBeTruthy();
    expect(within(deel).getByRole('link', { name: 'Jeugdhulp aanvragen' }).getAttribute('href')).toBe(
      '/jeugd/aanvragen',
    );
    expect(await screen.findByRole('list', { name: 'Uw meldingen' })).toBeTruthy();
  });

  it('na het besluit: de dag van het besluit in plaats van de uiterste datum (R-043)', async () => {
    bff.routes['GET /api/portaal/jeugd/aanvragen'] = () => ({ status: 200, lichaam: eigenJeugdaanvragenMetBesluit });
    render(<App />);

    const lijst = await screen.findByRole('list', { name: 'Uw aanvragen voor jeugdhulp' });
    expect(within(lijst).getByText('Besluit van').nextElementSibling?.textContent).toBe('14 december 2026');
    expect(within(lijst).queryByText('Beslissing uiterlijk op')).toBeNull();
  });

  it('wacht de gemeente op een aanvulling, dan is de laatste dag nog niet bekend (R-094)', async () => {
    bff.routes['GET /api/portaal/jeugd/aanvragen'] = () => ({
      status: 200,
      lichaam: eigenJeugdaanvragenWachtOpAanvulling,
    });
    render(<App />);
    expect(await screen.findByText('nog niet bekend, de gemeente wacht op iets van u')).toBeTruthy();
  });

  it('na het intrekken: die dag in plaats van de uiterste datum (R-049)', async () => {
    bff.routes['GET /api/portaal/jeugd/aanvragen'] = () => ({ status: 200, lichaam: eigenJeugdaanvragenIngetrokken });
    render(<App />);

    const lijst = await screen.findByRole('list', { name: 'Uw aanvragen voor jeugdhulp' });
    expect(within(lijst).getByText('Ingetrokken op').nextElementSibling?.textContent).toBe('27 november 2026');
    expect(within(lijst).queryByText('Beslissing uiterlijk op')).toBeNull();
  });

  it('geen aanvragen', async () => {
    bff.routes['GET /api/portaal/jeugd/aanvragen'] = () => ({ status: 200, lichaam: geenJeugdaanvragen });
    render(<App />);

    expect(await screen.findByText('Er zijn geen aanvragen voor jeugdhulp om te tonen.')).toBeTruthy();
  });

  it('Jeugd niet bereikbaar: de Wmo-meldingen blijven staan', async () => {
    bff.routes['GET /api/portaal/jeugd/aanvragen'] = () => ({ status: 500 });
    render(<App />);

    const deel = await screen.findByRole('region', { name: 'Jeugdhulp voor uw kind' });
    expect((await within(deel).findByRole('alert')).textContent).toMatch(/aanvragen voor jeugdhulp konden niet/);
    expect(await screen.findByRole('list', { name: 'Uw meldingen' })).toBeTruthy();
  });
});

describe('bijzondere bijstand, op Mijn zaken (R-060 van inkomen)', () => {
  const FORMULIER = 'GET /api/portaal/inkomen/formulier';
  const AANVRAGEN = 'GET /api/portaal/inkomen/aanvragen';
  beforeEach(() => {
    bff.ingelogd();
    bff.routes['GET /api/portaal/meldingen'] = () => ({ status: 200, lichaam: eigenMeldingen });
    bff.routes['GET /api/portaal/jeugd/aanvragen'] = () => ({ status: 200, lichaam: geenJeugdaanvragen });
    bff.routes[FORMULIER] = () => ({ status: 200, lichaam: bijstandsformulier });
    bff.routes[AANVRAGEN] = () => ({ status: 200, lichaam: eigenBijstandsaanvragen });
  });

  it('de aanvragen met de uiterste datum, en een link naar aanvragen', async () => {
    render(<App />);

    const deel = await screen.findByRole('region', { name: 'Bijzondere bijstand' });
    expect(within(deel).getByRole('link', { name: 'Bijzondere bijstand aanvragen' }).getAttribute('href')).toBe(
      '/bijstand/aanvragen',
    );
    const lijst = within(deel).getByRole('list', { name: 'Uw aanvragen voor bijzondere bijstand' });
    expect(within(lijst).getByRole('link', { name: 'Aanvraag van 8 februari 2027' }).getAttribute('href')).toBe(
      '/bijstand/aanvragen/IA-1',
    );
    expect(within(lijst).getByText('2027-000007')).toBeTruthy();
    expect(within(lijst).getByText('5 april 2027')).toBeTruthy();
  });

  it('wacht de gemeente op stukken, dan is de laatste dag nog niet bekend (R-061)', async () => {
    bff.routes[AANVRAGEN] = () => ({ status: 200, lichaam: eigenBijstandsaanvragenDieWachten });
    render(<App />);

    expect(await screen.findByText('nog niet bekend, de gemeente wacht op uw stukken')).toBeTruthy();
    expect(screen.queryByText('5 april 2027')).toBeNull();
  });

  it('na het besluit staat de dag van bekendmaken er, en geen uiterste dag meer (R-068)', async () => {
    bff.routes[AANVRAGEN] = () => ({ status: 200, lichaam: eigenBijstandsaanvragenMetBesluit });
    window.history.replaceState({}, '', '/');
    render(<App />);

    expect((await screen.findByText('Besluit bekendgemaakt op')).nextElementSibling?.textContent).toBe(
      '24 februari 2027',
    );
    expect(screen.queryByText('Beslissing uiterlijk op')).toBeNull();
  });

  it('kan aanvragen in deze gemeente niet (meer), dan staan de eerdere aanvragen er nog wel', async () => {
    bff.routes[FORMULIER] = () => ({ status: 200, lichaam: geenBijstandsformulier });
    render(<App />);

    expect(await screen.findByRole('list', { name: 'Uw aanvragen voor bijzondere bijstand' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Bijzondere bijstand aanvragen' })).toBeNull();
  });

  it('kan aanvragen niet en is er niets aangevraagd, dan staat het deel er niet', async () => {
    bff.routes[FORMULIER] = () => ({ status: 200, lichaam: geenBijstandsformulier });
    bff.routes[AANVRAGEN] = () => ({ status: 200, lichaam: geenBijstandsaanvragen });
    render(<App />);

    await screen.findByRole('list', { name: 'Uw meldingen' });
    await screen.findByText('Er zijn geen aanvragen voor jeugdhulp om te tonen.');
    expect(screen.queryByRole('region', { name: 'Bijzondere bijstand' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('Inkomen niet bereikbaar: de andere zaken blijven staan', async () => {
    bff.routes[AANVRAGEN] = () => ({ status: 500 });
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toMatch(/aanvragen voor bijzondere bijstand konden niet/);
    expect(await screen.findByRole('list', { name: 'Uw meldingen' })).toBeTruthy();
  });
});
