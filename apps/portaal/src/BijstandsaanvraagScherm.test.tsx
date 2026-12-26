import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { beschrijvingVan } from './test/beschrijving';
import { gebruikNepBff } from './test/nep-bff';
import {
  bijstandsaanvraag,
  bijstandsaanvraagBijMedewerker,
  bijstandsaanvraagMetBesluitVanDeRaad,
} from './voorbeelden/bijstandsaanvraag';
import { besluitVanDeRaad } from './voorbeelden/bijstandsdocument';

// Eén eigen aanvraag voor bijzondere bijstand (`/bijstand/aanvragen/:id`, R-060 tot en met R-062 van inkomen).

const bff = gebruikNepBff();
const AANVRAAG = `/api/portaal/inkomen/aanvragen/${bijstandsaanvraag.id}`;
const DOCUMENTEN = `POST ${AANVRAAG}/documenten`;

function opAanvraag(status: number, lichaam?: unknown) {
  window.history.replaceState({}, '', `/bijstand/aanvragen/${bijstandsaanvraag.id}`);
  bff.routes[`GET ${AANVRAAG}`] = () => ({ status, ...(lichaam === undefined ? {} : { lichaam }) });
  render(<App />);
}

const bij = (naam: string | RegExp) => screen.getByText(naam).nextElementSibling?.textContent?.replace(/\s/g, ' ');

async function verstuur(bestand?: File) {
  const veld = await screen.findByLabelText(/^Kies /);
  if (bestand !== undefined) fireEvent.change(veld, { target: { files: [bestand] } });
  fireEvent.click(screen.getByRole('button', { name: 'Besluit versturen' }));
  return veld;
}
const PDF = () => new File(['%PDF-1.7 synthetisch'], 'besluit.pdf', { type: 'application/pdf' });

describe('mijn aanvraag voor bijzondere bijstand (R-060)', () => {
  beforeEach(() => bff.ingelogd());

  it('V-I1: de datums, wat er nu gebeurt en wat de inwoner invulde', async () => {
    opAanvraag(200, bijstandsaanvraag);

    expect(await screen.findByRole('heading', { level: 1, name: 'Bijzondere bijstand' })).toBeTruthy();
    expect(bij('Zaaknummer')).toBe('2027-000007');
    expect(bij('Ontvangen op')).toBe('8 februari 2027');
    expect(bij('Beslissing uiterlijk op')).toBe('5 april 2027');
    expect(bij('Berichten via dit portaal')).toBe('ja');
    expect(bij('Met wie u woont')).toBe('Ik woon alleen');
    expect(bij('Inkomen in januari 2027')).toBe('€ 1.448,05');
    expect(bij('Vermogen')).toBe('niet meer dan € 8.265,00');
    expect(bij('Rekeningnummer')).toBe('NL91ABNA0417164300');
    expect(screen.getByText(bijstandsaanvraag.beslissing.uitleg)).toBeTruthy();
    expect(screen.queryByText(/per post/)).toBeNull();
  });

  it('V-I16: buiten de route staat er dat een medewerker de aanvraag behandelt, en geen afwijzing', async () => {
    opAanvraag(200, bijstandsaanvraagBijMedewerker);

    expect(await screen.findByText(/^Een medewerker van de gemeente behandelt uw aanvraag/)).toBeTruthy();
    expect(bij('Vermogen')).toBe('€ 9.000,00');
    expect(screen.getByText('U krijgt het besluit per post, niet via dit portaal.')).toBeTruthy();
    expect(screen.queryByText(/afgewezen|afwijzing/i)).toBeNull();
  });

  it('niet gevonden of van een ander: geen onderscheid', async () => {
    opAanvraag(404);

    expect((await screen.findByRole('alert')).textContent).toMatch(/U kunt deze aanvraag niet bekijken/);
    expect(document.title).toBe('Aanvraag niet gevonden · Mijn Wmo');
  });

  it('niet opgehaald: een fout, en niet "niet gevonden"', async () => {
    opAanvraag(500);

    expect((await screen.findByRole('alert')).textContent).toMatch(/kon niet worden opgehaald/);
  });
});

describe('het besluit van de Raad voor Rechtsbijstand (R-060; V-I25)', () => {
  beforeEach(() => bff.ingelogd());

  it('later toevoegen: met de CSRF-header, en daarna staat de datum er', async () => {
    bff.routes[DOCUMENTEN] = () => ({ status: 201, lichaam: besluitVanDeRaad });
    opAanvraag(200, bijstandsaanvraag);
    expect(await screen.findByText(/Dan kunt u het later hier toevoegen\. Uw aanvraag is al ontvangen\./)).toBeTruthy();
    // De omschrijving van de zaak hoeft de gemeente niet te zien.
    expect(beschrijvingVan(screen.getByLabelText('Kies het besluit'))).toContain('Die mag u onleesbaar maken');

    await verstuur(PDF());

    expect((await screen.findByRole('status')).textContent).toBe('Uw besluit is verstuurd.');
    expect(screen.getByText('Uw besluit is ontvangen op 10 februari 2027.')).toBeTruthy();
    const verzoek = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(verzoek?.headers.get('X-Werkplek')).toBe('1');
    expect(JSON.parse(verzoek?.lichaam ?? '{}')).toEqual({
      inhoud: btoa('%PDF-1.7 synthetisch'),
      inzending: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
  });

  it('al toegevoegd: de datum, en een ander bestand kan nog', async () => {
    opAanvraag(200, bijstandsaanvraagMetBesluitVanDeRaad);

    expect(await screen.findByText('Uw besluit is ontvangen op 10 februari 2027.')).toBeTruthy();
    expect(screen.getByLabelText(/^Kies een ander bestand/)).toBeTruthy();
  });

  it('zonder bestand: de fout bij het veld met de focus, en geen verzoek', async () => {
    opAanvraag(200, bijstandsaanvraag);

    const veld = await verstuur();

    expect(document.activeElement).toBe(veld);
    expect(beschrijvingVan(veld)).toContain('Kies eerst een bestand.');
    expect(bff.verzoeken.filter((v) => v.methode === 'POST')).toEqual([]);
  });

  it.each([
    [422, 'Alleen PDF, JPEG of PNG, hoogstens 5 MB.'],
    [413, 'Alleen PDF, JPEG of PNG, hoogstens 5 MB.'],
  ])('een verkeerd bestand (%i): de fout bij het veld', async (status, tekst) => {
    bff.routes[DOCUMENTEN] = () => ({ status });
    opAanvraag(200, bijstandsaanvraag);

    const veld = await verstuur(PDF());

    await waitFor(() => expect(beschrijvingVan(veld)).toContain(tekst));
  });

  it.each([
    [409, /Uw vorige bestand was al ontvangen\. Dit bestand is nog niet verstuurd\./],
    [503, /^Uw aanvraag is even bezet\. Uw bestand is niet verstuurd; probeer het zo opnieuw\.$/],
    [500, /^Uw bestand kon niet worden verstuurd\. Probeer het opnieuw\.$/],
  ])('niet verstuurd (%i): een melding', async (status, tekst) => {
    bff.routes[DOCUMENTEN] = () => ({ status });
    opAanvraag(200, bijstandsaanvraag);

    await verstuur(PDF());

    expect((await screen.findByRole('alert')).textContent).toMatch(tekst);
    expect(screen.queryByText(/Uw besluit is ontvangen op/)).toBeNull();
  });
});
