import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff } from './test/nep-bff';
import { jeugdaanvraagDoorgestuurd as doorgestuurdBericht, jeugdzaakGesloten } from './voorbeelden/bericht';
import { berichtenMetJeugdeinde } from './voorbeelden/berichten';
import { eigenJeugdaanvragenMetEinde } from './voorbeelden/eigen-jeugdaanvragen';
import {
  jeugdaanvraag,
  jeugdaanvraagDoorgestuurd,
  jeugdaanvraagGesloten,
  jeugdaanvraagGeslotenZonderBericht,
  jeugdaanvraagZonderInstemming,
} from './voorbeelden/jeugdaanvraag';
import { geenJeugddocumenten } from './voorbeelden/jeugddocumenten';

// Wat de ouder ziet als de gemeente de aanvraag jeugdhulp doorstuurt (R-095) of de zaak zonder besluit sluit (R-096 van jeugd; GC-322, GC-323).

const bff = gebruikNepBff();
const geef = (pad: string, lichaam: unknown) => {
  bff.routes[`GET /api/portaal/${pad}`] = () => ({ status: 200, lichaam });
};
function open(pad: string) {
  window.history.replaceState({}, '', pad);
  render(<App />);
}
const waarde = (naam: string) => screen.getByText(naam).nextElementSibling?.textContent;
const PAD = `jeugd/aanvragen/${jeugdaanvraag.id}`;

beforeEach(() => {
  bff.ingelogd();
  geef(`${PAD}/documenten`, geenJeugddocumenten);
});

describe('de bevestiging als bericht', () => {
  it('in de lijst staat niet over welk kind het gaat', async () => {
    geef('berichten', berichtenMetJeugdeinde);
    geef('kennisgeving', { adres: null, wilKennisgeving: true, opnieuwInstellen: false });
    open('/berichten');
    expect(
      await screen.findByRole('link', { name: 'Uw zaak over jeugdhulp is gesloten van 23 november 2026' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Uw aanvraag voor jeugdhulp is doorgestuurd van 20 november 2026' }),
    ).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Kyona/);
  });

  it('doorgestuurd: voor wie, naar wie, wanneer en waarom', async () => {
    geef(`berichten/${doorgestuurdBericht.id}`, doorgestuurdBericht);
    open(`/berichten/${doorgestuurdBericht.id}`);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Uw aanvraag voor jeugdhulp is doorgestuurd' }),
    ).toBeTruthy();
    expect(['Voor', 'Aangevraagd', 'Aanvraagdatum', 'Doorgestuurd naar', 'Doorgestuurd op'].map(waarde)).toEqual([
      'Kyona Synthetisch',
      'ambulante jeugdhulp',
      '16 november 2026',
      'Gemeente Heuvelstad',
      '19 november 2026',
    ]);
    for (const tekst of ['reden', 'gevolg', 'daarna'] as const)
      expect(screen.getByText(doorgestuurdBericht.inhoud[tekst])).toBeTruthy();
  });

  it('gesloten: wanneer en waarom', async () => {
    geef(`berichten/${jeugdzaakGesloten.id}`, jeugdzaakGesloten);
    open(`/berichten/${jeugdzaakGesloten.id}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Uw zaak over jeugdhulp is gesloten' })).toBeTruthy();
    expect(waarde('Gesloten op')).toBe('23 november 2026');
    expect(screen.getByText(jeugdzaakGesloten.inhoud.reden)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Bekijk uw aanvraag' }).getAttribute('href')).toBe(
      `/jeugd/aanvragen/${jeugdzaakGesloten.aanvraag}`,
    );
  });
});

describe('mijn aanvraag', () => {
  it('doorgestuurd: geen beslisdatum meer, en de link naar de bevestiging', async () => {
    geef(PAD, jeugdaanvraagDoorgestuurd);
    open(`/jeugd/aanvragen/${jeugdaanvraag.id}`);
    const link = await screen.findByRole('link', { name: 'Lees de bevestiging' });
    expect(link.getAttribute('href')).toBe('/berichten/JB-DOORGESTUURD-1');
    expect(link.closest('p')?.textContent).toMatch(/doorgestuurd en behandelt haar niet verder\. U krijgt er geen/);
    expect(waarde('Doorgestuurd op')).toBe('20 november 2026');
    expect(screen.queryByText('Beslissing uiterlijk op')).toBeNull();
    expect(screen.getByText(jeugdaanvraag.acuteNood.uitleg)).toBeTruthy();
  });

  it('gesloten: de dag en de bevestiging, zonder wat te doen bij acute nood', async () => {
    geef(PAD, jeugdaanvraagGesloten);
    open(`/jeugd/aanvragen/${jeugdaanvraag.id}`);
    expect((await screen.findByRole('link', { name: 'Lees de bevestiging' })).getAttribute('href')).toBe(
      '/berichten/JB-GESLOTEN-1',
    );
    expect(waarde('Gesloten op')).toBe('23 november 2026');
    expect(screen.queryByText(jeugdaanvraag.acuteNood.uitleg)).toBeNull();
  });

  it('gesloten zonder bericht: geen reden, en geen belofte van een brief', async () => {
    geef(PAD, jeugdaanvraagGeslotenZonderBericht);
    open(`/jeugd/aanvragen/${jeugdaanvraag.id}`);
    const zin = await screen.findByText(/^De gemeente heeft deze zaak gesloten\. U krijgt er geen besluit over\./);
    expect(zin.textContent).toMatch(/Heeft u een vraag\? Neem dan contact op met de gemeente\.$/);
    expect(screen.queryByText(/brief|per post|overleden/)).toBeNull();
  });

  it('wie net te laat instemt, leest waarom het niet meer kan', async () => {
    geef(PAD, jeugdaanvraagZonderInstemming);
    bff.routes[`POST /api/portaal/${PAD}/instemming`] = () => ({
      status: 409,
      lichaam: { message: 'een zin', reden: 'doorgestuurd' },
    });
    open(`/jeugd/aanvragen/${jeugdaanvraag.id}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Ik wil berichten in dit portaal krijgen' }));
    expect(await screen.findByText('Dit kan niet meer. De gemeente heeft uw aanvraag doorgestuurd.')).toBeTruthy();
  });

  it('op Mijn zaken staat de dag in plaats van de beslisdatum', async () => {
    geef('meldingen', []);
    geef('jeugd/aanvragen', eigenJeugdaanvragenMetEinde);
    open('/');
    expect((await screen.findByText('Gesloten op')).nextElementSibling?.textContent).toBe('23 november 2026');
    expect(waarde('Doorgestuurd op')).toBe('20 november 2026');
    expect(screen.queryByText('Beslissing uiterlijk op')).toBeNull();
  });
});
