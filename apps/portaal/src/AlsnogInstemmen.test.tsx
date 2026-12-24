import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff } from './test/nep-bff';
import { aanvraagGedaan, aanvraagZonderInstemming } from './voorbeelden/aanvraag';
import { jeugdaanvraag, jeugdaanvraagZonderInstemming } from './voorbeelden/jeugdaanvraag';
import { geenJeugddocumenten } from './voorbeelden/jeugddocumenten';
import { zaak } from './voorbeelden/zaak';

// Later alsnog instemmen met berichten via het portaal (R-025 van wmo-aanvraag, R-037 van jeugd; Awb art. 2:8), bij de eigen
// aanvraag van de Wmo en bij die voor jeugdhulp.
const bff = gebruikNepBff();
const KNOP = 'Ik wil berichten in dit portaal krijgen';
const domeinen = [
  {
    naam: 'Wmo',
    adres: `/meldingen/${zaak.id}`,
    aanvraag: `/api/portaal/meldingen/${zaak.id}/aanvraag`,
    kan: aanvraagZonderInstemming,
    kanNiet: aanvraagGedaan,
    gevolg: /alle berichten over uw meldingen en aanvragen bij de Wmo/,
  },
  {
    naam: 'Jeugd',
    adres: `/jeugd/aanvragen/${jeugdaanvraag.id}`,
    aanvraag: `/api/portaal/jeugd/aanvragen/${jeugdaanvraag.id}`,
    kan: jeugdaanvraagZonderInstemming,
    kanNiet: jeugdaanvraag,
    gevolg: /alleen voor deze aanvraag/,
  },
];

describe.each(domeinen)('later alsnog instemmen: $naam', ({ adres, aanvraag, kan, kanNiet, gevolg }) => {
  beforeEach(() => {
    bff.ingelogd();
    bff.routes[`GET /api/portaal/meldingen/${zaak.id}`] = () => ({ status: 200, lichaam: zaak });
    bff.routes[`GET /api/portaal/meldingen/${zaak.id}/documenten`] = () => ({ status: 200, lichaam: [] });
    bff.routes[`GET /api/portaal/jeugd/aanvragen/${jeugdaanvraag.id}/documenten`] = () => ({
      status: 200,
      lichaam: geenJeugddocumenten,
    });
  });
  const opHetScherm = (lichaam: unknown) => {
    window.history.replaceState({}, '', adres);
    bff.routes[`GET ${aanvraag}`] = () => ({ status: 200, lichaam });
    render(<App />);
  };
  const antwoordOpDeKnop = async (antwoord: {
    status: number;
    lichaam?: unknown;
    headers?: Record<string, string>;
  }) => {
    bff.routes[`POST ${aanvraag}/instemming`] = () => antwoord;
    opHetScherm(kan);
    fireEvent.click(await screen.findByRole('button', { name: KNOP }));
  };

  it('zegt vooraf wat er verandert, legt de keuze pas met de knop vast, en meldt het', async () => {
    bff.routes[`POST ${aanvraag}/instemming`] = () => ({ status: 204 });
    opHetScherm(kan);
    const knop = await screen.findByRole('button', { name: KNOP });
    expect(screen.getByText(gevolg)).toBeTruthy();
    expect(screen.getByText(/U krijgt het besluit nu per post\./)).toBeTruthy();
    expect(screen.getByText('U kunt deze keuze later niet zelf terugdraaien.')).toBeTruthy();
    expect(bff.verzoeken.filter((v) => v.methode === 'POST')).toEqual([]);

    fireEvent.click(knop);

    const klaar = await screen.findByRole('status');
    expect(klaar.textContent).toBe('Uw keuze is opgeslagen. U krijgt het besluit als bericht in dit portaal.');
    expect(document.activeElement?.contains(klaar)).toBe(true);
    expect(screen.queryByRole('button', { name: KNOP })).toBeNull();
    const verzoek = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(verzoek).toMatchObject({ pad: `${aanvraag}/instemming` });
    expect(verzoek?.headers.get('X-Werkplek')).toBe('1');
  });

  it('wie al instemde, of te laat is, ziet de keuze niet', async () => {
    opHetScherm(kanNiet);
    await waitFor(() => expect(bff.verzoeken.some((v) => v.pad === aanvraag)).toBe(true));
    await screen.findAllByText(/aangevraagd|Aangevraagd/);
    expect(screen.queryByRole('button', { name: KNOP })).toBeNull();
    cleanup();
  });

  it('intussen vastgesteld: het besluit komt per post, en de knop is weg', async () => {
    await antwoordOpDeKnop({ status: 409, lichaam: { reden: 'al vastgesteld' } });

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Dit kan niet meer. U krijgt het besluit op uw aanvraag per post.',
    );
    expect(screen.queryByRole('button', { name: KNOP })).toBeNull();
  });

  it('intussen ingetrokken: er komt geen besluit, en de knop is weg (R-048)', async () => {
    await antwoordOpDeKnop({ status: 409, lichaam: { reden: 'ingetrokken' } });

    expect((await screen.findByRole('alert')).textContent).toBe('Dit kan niet meer. Uw aanvraag is ingetrokken.');
    expect(screen.queryByRole('button', { name: KNOP })).toBeNull();
  });

  it('in een ander venster al ingestemd: dan is het gewoon gelukt', async () => {
    await antwoordOpDeKnop({ status: 409, lichaam: { reden: 'al ingestemd' } });

    expect((await screen.findByRole('status')).textContent).toContain('Uw keuze is opgeslagen.');
  });

  it('even bezet, of een fout: niets opgeslagen, en de knop blijft', async () => {
    await antwoordOpDeKnop({ status: 503, headers: { 'Retry-After': '2' } });
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Uw aanvraag is even bezet. Uw keuze is niet opgeslagen; probeer het over 2 seconden opnieuw.',
    );

    bff.routes[`POST ${aanvraag}/instemming`] = () => ({ status: 404 });
    fireEvent.click(screen.getByRole('button', { name: KNOP }));
    expect((await screen.findByText(/Uw keuze kon niet worden opgeslagen/)).closest('[role=alert]')).toBeTruthy();
    expect(screen.getByRole('button', { name: KNOP })).toBeTruthy();
  });
});
