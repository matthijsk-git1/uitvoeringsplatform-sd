import { cleanup, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff } from './test/nep-bff';
import {
  jeugdaanvraag,
  jeugdaanvraagBesluitPerPost,
  jeugdaanvraagIngetrokken,
  jeugdaanvraagIngetrokkenPerPost,
  jeugdaanvraagMetBesluit,
  jeugdaanvraagWachtOpAanvulling,
} from './voorbeelden/jeugdaanvraag';
import { geenJeugddocumenten, jeugddocumenten } from './voorbeelden/jeugddocumenten';

// Eén eigen aanvraag voor jeugdhulp (`/jeugd/aanvragen/:id`, R-039).

const bff = gebruikNepBff();
const AANVRAAG = `GET /api/portaal/jeugd/aanvragen/${jeugdaanvraag.id}`;
const DOCUMENTEN = `${AANVRAAG}/documenten`;

function opAanvraag(status: number, lichaam?: unknown) {
  window.history.replaceState({}, '', `/jeugd/aanvragen/${jeugdaanvraag.id}`);
  bff.routes[AANVRAAG] = () => ({ status, ...(lichaam === undefined ? {} : { lichaam }) });
  render(<App />);
}

describe('mijn aanvraag voor jeugdhulp (R-039)', () => {
  beforeEach(() => {
    bff.ingelogd();
    bff.routes[DOCUMENTEN] = () => ({ status: 200, lichaam: geenJeugddocumenten });
  });

  it('voor wie, wat, de hulpvraag, de uiterste datum en waar de ouder terecht kan', async () => {
    opAanvraag(200, jeugdaanvraag);

    expect(await screen.findByRole('heading', { level: 1, name: 'Jeugdhulp voor Kyona' })).toBeTruthy();
    for (const tekst of [
      jeugdaanvraag.zaaknummer,
      'ambulante jeugdhulp',
      '16 november 2026',
      '11 januari 2027',
      'ja',
      jeugdaanvraag.hulpvraag,
      jeugdaanvraag.beslissing.uitleg,
      jeugdaanvraag.vertrouwenspersoon.uitleg,
      jeugdaanvraag.acuteNood.uitleg,
    ]) {
      expect(screen.getByText(tekst)).toBeTruthy();
    }
  });

  it('zonder berichten via het portaal: het portaal zegt dat het besluit per post komt (AUD-004)', async () => {
    opAanvraag(200, { ...jeugdaanvraag, instemmingPortaal: false });

    expect(await screen.findByText(/^U krijgt het besluit per post, niet via dit portaal\./)).toBeTruthy();
  });

  it('met berichten via het portaal staat die zin er niet', async () => {
    opAanvraag(200, jeugdaanvraag);

    await screen.findByRole('heading', { level: 1, name: 'Jeugdhulp voor Kyona' });
    expect(screen.queryByText(/^U krijgt het besluit per post/)).toBeNull();
  });

  it('na het besluit: de dag en een link naar het besluit, en geen uiterste datum meer (R-043)', async () => {
    opAanvraag(200, jeugdaanvraagMetBesluit);

    const link = await screen.findByRole('link', { name: 'Lees het besluit' });
    expect(link.getAttribute('href')).toBe('/berichten/JB-2');
    expect(screen.getByText('Besluit van').nextElementSibling?.textContent).toBe('14 december 2026');
    expect(screen.queryByText('Beslissing uiterlijk op')).toBeNull();
    expect(screen.queryByText(jeugdaanvraag.beslissing.uitleg)).toBeNull();
    expect(screen.getByText(jeugdaanvraag.vertrouwenspersoon.uitleg)).toBeTruthy();
  });

  it('een besluit per post: de dag van verzending, en geen link naar een bericht (R-043)', async () => {
    opAanvraag(200, jeugdaanvraagBesluitPerPost);

    expect(
      await screen.findByText(/^U krijgt het besluit per post\. Daarin staat ook hoe u bezwaar kunt maken/),
    ).toBeTruthy();
    expect(screen.getByText('Besluit van').nextElementSibling?.textContent).toBe('14 december 2026');
    expect(screen.getByText('Per post verstuurd op').nextElementSibling?.textContent).toBe('15 december 2026');
    expect(screen.queryByRole('link', { name: 'Lees het besluit' })).toBeNull();
  });

  it('ingetrokken: de dag en een link naar de bevestiging, en geen uiterste datum meer (R-049, GC-204)', async () => {
    opAanvraag(200, jeugdaanvraagIngetrokken);

    const link = await screen.findByRole('link', { name: 'Lees de bevestiging' });
    expect(link.getAttribute('href')).toBe('/berichten/JB-3');
    expect(link.closest('p')?.textContent).toMatch(
      /^U heeft deze aanvraag ingetrokken\. U krijgt er geen besluit over\./,
    );
    expect(screen.getByText('Ingetrokken op').nextElementSibling?.textContent).toBe('27 november 2026');
    expect(screen.queryByText('Beslissing uiterlijk op')).toBeNull();
    expect(screen.queryByText(jeugdaanvraag.beslissing.uitleg)).toBeNull();
    expect(screen.getByText(jeugdaanvraag.acuteNood.uitleg)).toBeTruthy();
  });

  it('ingetrokken zonder berichten via het portaal: er komt een brief, en geen besluit (R-049)', async () => {
    opAanvraag(200, jeugdaanvraagIngetrokkenPerPost);

    expect(await screen.findByText(/De gemeente stuurt u hierover een brief\./)).toBeTruthy();
    expect(screen.queryByText(/^U krijgt het besluit per post/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Lees de bevestiging' })).toBeNull();
  });

  it('de documenten die de gemeente deelde: de soort, en ophalen als bijlage (R-042)', async () => {
    bff.routes[DOCUMENTEN] = () => ({ status: 200, lichaam: jeugddocumenten });
    opAanvraag(200, jeugdaanvraag);

    const link = await screen.findByRole('link', { name: 'Informatie van school' });
    expect(link.getAttribute('href')).toBe(`/api/portaal/jeugd/aanvragen/${jeugdaanvraag.id}/documenten/JD-1`);
    expect(link.closest('li')?.textContent).toBe('Informatie van school (PDF, 240 kB, gedeeld op 24 november 2026)');
  });

  it('nog niets gedeeld, en documenten die niet zijn op te halen', async () => {
    opAanvraag(200, jeugdaanvraag);
    expect(await screen.findByText('Er zijn nog geen documenten met u gedeeld.')).toBeTruthy();
    cleanup();

    bff.routes[DOCUMENTEN] = () => ({ status: 404 });
    opAanvraag(200, jeugdaanvraag);
    expect((await screen.findByRole('alert')).textContent).toMatch(/documenten konden niet worden opgehaald/);
    expect(screen.getByText(jeugdaanvraag.hulpvraag)).toBeTruthy();
  });

  it('een termijn die niet te bepalen is: "onbekend" (ADR-0015)', async () => {
    opAanvraag(200, {
      ...jeugdaanvraag,
      beslissing: { einddatum: null, uitleg: 'Niet te berekenen.', staatStil: false },
    });

    expect(await screen.findByText('onbekend')).toBeTruthy();
  });

  it('wacht de gemeente op een aanvulling, dan is de laatste dag nog niet bekend, met waarom (R-094)', async () => {
    opAanvraag(200, jeugdaanvraagWachtOpAanvulling);

    expect(await screen.findByText('nog niet bekend, de gemeente wacht op iets van u')).toBeTruthy();
    expect(screen.getByText(/^De gemeente wacht op een aanvulling van de aanvraag\./)).toBeTruthy();
  });

  it('bestaat niet of mag nu niet (404): één antwoord, zonder reden', async () => {
    opAanvraag(404);

    expect(await screen.findByRole('heading', { level: 1, name: 'Aanvraag niet gevonden' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/U kunt deze aanvraag nu niet bekijken/);
    expect(screen.queryByText(/gezag/)).toBeNull();
  });

  it('een fout bij het ophalen', async () => {
    opAanvraag(500);

    expect((await screen.findByRole('alert')).textContent).toMatch(/kon niet worden opgehaald/);
  });
});
