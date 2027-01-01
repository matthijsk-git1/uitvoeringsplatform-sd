import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff } from './test/nep-bff';
import {
  aanvraagDoorgestuurd,
  aanvraagGedaan,
  aanvraagInGeslotenZaak,
  aanvraagZonderInstemming,
  nogGeenAanvraag,
} from './voorbeelden/aanvraag';
import { meldingDoorgestuurd, zaakGesloten } from './voorbeelden/bericht';
import { berichtenMetEinde } from './voorbeelden/berichten';
import { kees } from './voorbeelden/eigen-gegevens';
import { eigenMeldingen } from './voorbeelden/eigen-meldingen';
import { doorgestuurdeZaak, geslotenZaak, zaak } from './voorbeelden/zaak';

// Wat de inwoner ziet als de gemeente zijn zaak doorstuurt (R-091) of zonder besluit sluit (R-092 van wmo-aanvraag; ADR-0055).

const bff = gebruikNepBff();
const geef = (pad: string, lichaam: unknown) => {
  bff.routes[`GET /api/portaal/${pad}`] = () => ({ status: 200, lichaam });
};
function open(pad: string) {
  window.history.replaceState({}, '', pad);
  render(<App />);
}
const waarde = (naam: string) => screen.getByText(naam).nextElementSibling?.textContent;

beforeEach(() => bff.ingelogd());

describe('de bevestiging als bericht', () => {
  it('beide staan in de lijst, met de dag', async () => {
    geef('berichten', berichtenMetEinde);
    geef('kennisgeving', { adres: null, wilKennisgeving: true, opnieuwInstellen: false });
    open('/berichten');
    expect(
      (await screen.findByRole('link', { name: 'Uw zaak is gesloten van 11 januari 2027' })).getAttribute('href'),
    ).toBe(`/berichten/${zaakGesloten.id}`);
    expect(screen.getByRole('link', { name: 'Uw zaak is doorgestuurd van 20 november 2026' })).toBeTruthy();
  });

  it('doorgestuurd: naar wie, wanneer en waarom, en wat te doen als het niet klopt', async () => {
    geef(`berichten/${meldingDoorgestuurd.id}`, meldingDoorgestuurd);
    open(`/berichten/${meldingDoorgestuurd.id}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Uw melding is doorgestuurd' })).toBeTruthy();
    expect(waarde('Uw melding van')).toBe('20 oktober 2026');
    expect(waarde('Doorgestuurd naar')).toBe('Gemeente Heuvelstad');
    expect(waarde('Doorgestuurd op')).toBe('19 november 2026');
    for (const tekst of ['reden', 'gevolg', 'daarna'] as const)
      expect(screen.getByText(meldingDoorgestuurd.inhoud[tekst])).toBeTruthy();
    expect(screen.queryByText(/bezwaar/i)).toBeNull();
  });

  it('gesloten: wanneer en waarom, en dat een aanvraag nog kan', async () => {
    geef(`berichten/${zaakGesloten.id}`, zaakGesloten);
    open(`/berichten/${zaakGesloten.id}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Uw zaak is gesloten' })).toBeTruthy();
    expect(waarde('Gesloten op')).toBe('11 januari 2027');
    for (const tekst of ['reden', 'gevolg', 'daarna'] as const)
      expect(screen.getByText(zaakGesloten.inhoud[tekst])).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Bekijk uw melding' }).getAttribute('href')).toBe('/meldingen/M-1');
  });
});

describe('mijn zaak', () => {
  it('gesloten zonder aanvraag: geen termijn, wel dat een aanvraag nog kan en de zaak dan weer opengaat', async () => {
    geef('meldingen/M-1', geslotenZaak);
    geef('meldingen/M-1/aanvraag', { ...nogGeenAanvraag, einde: geslotenZaak.einde });
    open('/meldingen/M-1');
    expect(await screen.findByText(/^De gemeente heeft deze zaak op 11 januari 2027 gesloten\./)).toBeTruthy();
    expect(await screen.findByText(/De gemeente opent uw zaak dan weer\.$/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Aanvraag doen' })).toBeTruthy();
    expect(screen.queryByText('Onderzoek uiterlijk klaar op')).toBeNull();
    expect(screen.queryByText('Persoonlijk plan')).toBeNull();
  });

  it('gesloten vóór het einde van het onderzoek: contact opnemen', async () => {
    geef('meldingen/M-1', { ...geslotenZaak, aanvragenMogelijk: { mogelijk: false, reden: null } });
    geef('meldingen/M-1/aanvraag', { ...nogGeenAanvraag, einde: geslotenZaak.einde });
    open('/meldingen/M-1');
    expect(await screen.findByText('Wilt u toch verder? Neem dan contact op met de gemeente.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Aanvraag doen' })).toBeNull();
  });

  it('doorgestuurd met een aanvraag: geen beslisdatum meer, en een eerder plan blijft staan', async () => {
    geef('meldingen/M-1', {
      ...doorgestuurdeZaak,
      persoonlijkPlan: { totEnMet: '2026-10-27', ontvangen: ['2026-10-22T10:00:00.000Z'] },
    });
    geef('meldingen/M-1/aanvraag', aanvraagDoorgestuurd);
    open('/meldingen/M-1');
    expect(await screen.findByText(/op 19 november 2026 doorgestuurd en behandelt haar niet verder\./)).toBeTruthy();
    expect(await screen.findByText(/hulp bij het huishouden aangevraagd\./)).toBeTruthy();
    expect(screen.queryByText(/beslist uiterlijk/)).toBeNull();
    expect(screen.getByText('Uw persoonlijk plan is ontvangen op 22 oktober 2026.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Plan versturen' })).toBeNull();
  });

  it('doorgestuurd zonder aanvraag: hier kan geen aanvraag meer', async () => {
    geef('meldingen/M-1', doorgestuurdeZaak);
    geef('meldingen/M-1/aanvraag', { ...nogGeenAanvraag, einde: doorgestuurdeZaak.einde });
    open('/meldingen/M-1');
    expect(await screen.findByText('U kunt hier geen aanvraag meer doen.')).toBeTruthy();
  });

  it('in Mijn Wmo staat bij een gesloten zaak geen uiterste datum van het onderzoek', async () => {
    geef('meldingen', [{ ...eigenMeldingen[1], status: 'gesloten' }]);
    open('/');
    expect(await screen.findByText('gesloten')).toBeTruthy();
    expect(screen.queryByText('Onderzoek uiterlijk klaar op')).toBeNull();
  });

  it.each([
    ['zaak gesloten', 'Dit kan niet meer. De gemeente heeft uw zaak gesloten.'],
    ['doorgestuurd', 'Dit kan niet meer. De gemeente heeft uw aanvraag doorgestuurd.'],
  ])('alsnog instemmen terwijl de zaak intussen eindigde (%s)', async (reden, tekst) => {
    geef('meldingen/M-1', zaak);
    geef('meldingen/M-1/aanvraag', aanvraagZonderInstemming);
    geef('meldingen/M-1/documenten', []);
    bff.routes['POST /api/portaal/meldingen/M-1/aanvraag/instemming'] = () => ({ status: 409, lichaam: { reden } });
    open('/meldingen/M-1');
    fireEvent.click(await screen.findByRole('button', { name: 'Ik wil berichten in dit portaal krijgen' }));
    expect((await screen.findByRole('alert')).textContent).toBe(tekst);
  });
});

describe('een aanvraag doen', () => {
  beforeEach(() => geef('mijn-gegevens', kees));

  it.each([
    [aanvraagInGeslotenZaak, /^De gemeente heeft deze zaak gesloten\./],
    [aanvraagDoorgestuurd, /^De gemeente heeft deze aanvraag doorgestuurd\./],
  ])('er ligt al een aanvraag en de zaak is klaar: geen beslisdatum', async (aanvraag, tekst) => {
    geef('meldingen/M-1/aanvraag', aanvraag);
    open('/meldingen/M-1/aanvragen');
    expect(await screen.findByText(tekst)).toBeTruthy();
    expect(screen.queryByText(aanvraagGedaan.aanvraag?.beslistermijn.uitleg ?? '')).toBeNull();
  });

  it('na het doorsturen kan het hier niet meer', async () => {
    geef('meldingen/M-1/aanvraag', { ...nogGeenAanvraag, einde: doorgestuurdeZaak.einde });
    open('/meldingen/M-1/aanvragen');
    expect(await screen.findByRole('heading', { level: 1, name: 'U kunt hier geen aanvraag meer doen' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Aanvraag bevestigen' })).toBeNull();
  });
});
