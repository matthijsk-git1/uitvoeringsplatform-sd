import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { jeugdconsulent } from './voorbeelden/ik';
import { ingetrokkenMetBericht, ingetrokkenMetBrief } from './voorbeelden/jeugdaanvraag-ingetrokken';
import { ingetrokkenJeugdbesluit } from './voorbeelden/jeugdbesluit';
import { jeugdintrekkingsbrief } from './voorbeelden/jeugdintrekkingsbrief';
import {
  jeugdzaak,
  jeugdzaakBesluitTeVersturen,
  jeugdzaakInBehandeling,
  jeugdzaakIngetrokken,
  jeugdzaakIngetrokkenPerPost,
  jeugdzaakTeSluiten,
} from './voorbeelden/jeugdzaak';

// Een aanvraag voor jeugdhulp intrekken (R-049 van jeugd, GC-204): wie het mag en of het kan, beslist de API; hier wat het scherm
// vraagt, stuurt en daarna toont.

const bff = gebruikNepBff();

const PAD = '/api/jeugd/aanvragen/JA-1';
const ZAAK = `GET ${PAD}`;
const INTREKKING = `POST ${PAD}/intrekking`;
const BRIEF = `${INTREKKING}/brief`;
const DAG = 'Dag waarop de ouder dit liet weten';
const VASTLEGGEN = 'Intrekken vastleggen';
const JA = 'Ja, de aanvraag is ingetrokken';

const open = (pad = '/jeugd/aanvragen/JA-1') => {
  window.history.replaceState({}, '', pad);
  render(<App />);
};
const geweigerd =
  (status: number, reden: string): Route =>
  () => ({ status, lichaam: { message: 'een zin', statusCode: status, reden } });
const verstuurd = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route);
const knop = (naam: string) => screen.queryByRole('button', { name: naam });
const klik = async (naam: string) => fireEvent.click(await screen.findByRole('button', { name: naam }));
/** Wat er in de lijst met gegevens achter dit woord staat. */
const gegeven = (naam: string) => screen.getByText(naam, { selector: 'dt' }).nextElementSibling?.textContent;

async function trekIn(): Promise<void> {
  fireEvent.change(await screen.findByLabelText(DAG), { target: { value: '2027-03-12' } });
  fireEvent.click(screen.getByRole('radio', { name: 'Per telefoon' }));
  await klik(VASTLEGGEN);
  await klik(JA);
}

beforeEach(() => {
  bff.ingelogd(jeugdconsulent);
  bff.routes[ZAAK] = ok(jeugdzaakInBehandeling);
});

describe('een aanvraag voor jeugdhulp intrekken (R-049)', () => {
  it('de dag en de manier, dan bevestigen met het gevolg; daarna is het dossier dicht (GC-204)', async () => {
    bff.routes[INTREKKING] = () => {
      bff.routes[ZAAK] = ok(jeugdzaakIngetrokken);
      return { status: 200, lichaam: ingetrokkenMetBericht };
    };
    open();
    fireEvent.change(await screen.findByLabelText(DAG), { target: { value: '2027-03-12' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Per telefoon' }));
    await klik(VASTLEGGEN);
    expect(verstuurd(INTREKKING)).toEqual([]);
    expect(screen.getByText(/op 12 maart 2027 introk, per telefoon\./).textContent).toMatch(
      /Het dossier gaat daarmee dicht en open taken vervallen\. Dit kan niet worden teruggedraaid: wil de ouder toch jeugdhulp, dan is een nieuwe aanvraag nodig/,
    );
    await klik(JA);

    const bericht = await screen.findByText(/^Vastgelegd:/);
    expect(bericht.textContent).toBe(
      'Vastgelegd: de aanvraag is ingetrokken op 12 maart 2027. De ouder krijgt de bevestiging als bericht in het portaal.',
    );
    await waitFor(() => expect(document.activeElement?.contains(bericht)).toBe(true));
    expect(verstuurd(INTREKKING).map((v) => v.body)).toEqual([{ dag: '2027-03-12', weg: 'telefoon' }]);
    expect(await screen.findByRole('heading', { name: 'Aanvraag ingetrokken' })).toBeTruthy();
    expect([gegeven('Ingetrokken op'), gegeven('Hoe de ouder dat liet weten'), gegeven('Bevestiging')]).toEqual([
      '12 maart 2027',
      'Per telefoon',
      'Bericht in het portaal',
    ]);
    expect(gegeven('Stand van het besluit')).toBe('ingetrokken');
    expect(screen.queryByText('Besluit uiterlijk')).toBeNull();
    expect(screen.queryByText(jeugdzaak.beslissing.uitleg)).toBeNull();
    expect(screen.getByText(/^Geen categorie: hoe lang een dossier blijft na het intrekken/)).toBeTruthy();
    for (const naam of [VASTLEGGEN, 'Brief openen', 'Dossier sluiten']) expect(knop(naam)).toBeNull();
  });

  it('niet bevestigen: er gaat niets naar de API, en de invoer blijft staan', async () => {
    open();
    fireEvent.change(await screen.findByLabelText(DAG), { target: { value: '2027-03-12' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Aan de balie' }));
    await klik(VASTLEGGEN);
    await klik('Annuleren');

    expect(verstuurd(INTREKKING)).toEqual([]);
    expect((screen.getByLabelText(DAG) as HTMLInputElement).value).toBe('2027-03-12');
  });

  it('zonder dag en manier: een fout bij elk veld, en niets naar de API', async () => {
    open();
    await klik(VASTLEGGEN);

    expect(await screen.findByText('Vul de dag in waarop de ouder dit liet weten.')).toBeTruthy();
    expect(screen.getByText('Kies hoe de ouder dit liet weten.')).toBeTruthy();
    expect(knop(JA)).toBeNull();
  });

  it('een dag die niet kan (422): bij het veld, en het formulier blijft open', async () => {
    bff.routes[INTREKKING] = geweigerd(422, 'dag van intrekken voor de aanvraag');
    open();
    await trekIn();

    expect(await screen.findByText('Op die dag was er nog geen aanvraag. Kies een latere dag.')).toBeTruthy();
    expect(screen.getByLabelText(DAG).getAttribute('aria-invalid')).toBe('true');
    expect(verstuurd(ZAAK)).toHaveLength(1);
  });

  it('even bezet (503): niets vastgelegd, en het formulier blijft open', async () => {
    bff.routes[INTREKKING] = () => ({ status: 503 });
    open();
    await trekIn();

    expect((await screen.findByRole('alert')).textContent).toMatch(
      /^Het intrekken is niet vastgelegd: de aanvraag is even bezet\./,
    );
    expect(verstuurd(ZAAK)).toHaveLength(1);
  });

  it.each([
    [
      422,
      'andere ouder heeft ook het gezag',
      /^Het intrekken is niet vastgelegd\. Een andere ouder heeft ook het gezag/,
    ],
    [422, 'aanvrager niet bevoegd', /heeft volgens de gezagsbron nu geen gezag/],
    [422, 'gezagsbron niet bereikbaar', /^Het intrekken is niet vastgelegd\. De gezagsbron antwoordt niet/],
    [409, 'al vastgesteld', /^Het intrekken is niet vastgelegd\. Het besluit is al vastgesteld/],
    [409, 'dossier gesloten', /^Het intrekken is niet vastgelegd\. Het dossier is gesloten/],
    [404, '', /niet \(meer\) aan jou toegewezen\. Het intrekken is niet vastgelegd\.$/],
  ])('geweigerd (%i, %s): waarom, en de aanvraag wordt opnieuw opgehaald', async (status, reden, tekst) => {
    bff.routes[INTREKKING] = geweigerd(status, reden);
    open();
    await trekIn();

    expect(await screen.findByText(tekst)).toBeTruthy();
    expect(verstuurd(ZAAK)).toHaveLength(2);
  });

  it.each([
    ['nog niet opgepakt', jeugdzaak],
    ['het besluit moet nog op de post', jeugdzaakBesluitTeVersturen],
    ['het besluit is bekendgemaakt', jeugdzaakTeSluiten],
  ])('%s: er is niets om in te trekken', async (_, zaak) => {
    bff.routes[ZAAK] = ok(zaak);
    open();

    await screen.findByRole('heading', { name: 'Hulpvraag' });
    expect(knop(VASTLEGGEN)).toBeNull();
  });
});

describe('de bevestiging per brief (R-049)', () => {
  it('openen en afdrukken, met het kind en zonder adres', async () => {
    bff.routes[INTREKKING] = () => {
      bff.routes[ZAAK] = ok(jeugdzaakIngetrokkenPerPost);
      return { status: 200, lichaam: ingetrokkenMetBrief };
    };
    bff.routes[BRIEF] = ok(jeugdintrekkingsbrief);
    open();
    await trekIn();
    expect((await screen.findByText(/^Vastgelegd:/)).textContent).toMatch(/Druk de bevestiging hieronder af/);
    expect(verstuurd(BRIEF)).toEqual([]);
    await klik('Brief openen');

    const brief = await screen.findByRole('article', { name: 'Uw aanvraag voor jeugdhulp is ingetrokken' });
    expect(within(brief).getByText('Aan: Olga Synthetisch')).toBeTruthy();
    expect(brief.textContent).toContain(
      'U heeft de gemeente op 12 maart 2027 per telefoon laten weten dat u niet verder wilt met uw aanvraag van 8 februari 2027 voor ambulante jeugdhulp voor Kai Synthetisch.',
    );
    expect(brief.textContent).toContain(jeugdintrekkingsbrief.gevolg);
    expect(brief.textContent).toContain(jeugdintrekkingsbrief.daarna);
    expect(screen.getByText('In de brief staat geen adres. Zoek het adres van de ouder op in de BRP.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(brief));
  });

  it('geen gezag meer: geen brief, en de vorige verdwijnt', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakIngetrokkenPerPost);
    bff.routes[BRIEF] = ok(jeugdintrekkingsbrief);
    open();
    await klik('Brief openen');
    await screen.findByRole('article');
    bff.routes[BRIEF] = geweigerd(422, 'aanvrager niet bevoegd');
    await klik('Brief openen');

    expect((await screen.findByRole('alert')).textContent).toMatch(
      /^De brief is niet geopend\. .* Verstuur de bevestiging nu niet\.$/,
    );
    expect(screen.queryByRole('article')).toBeNull();
  });
});

describe('de andere schermen na het intrekken (R-049)', () => {
  it('het besluit: dat er geen komt, en geen formulier', async () => {
    bff.routes[`GET ${PAD}/besluit`] = ok(ingetrokkenJeugdbesluit);
    open('/jeugd/aanvragen/JA-1/besluit');

    expect(await screen.findByText('De ouder heeft de aanvraag ingetrokken. Er komt geen besluit.')).toBeTruthy();
    expect(knop('Concept opslaan')).toBeNull();
  });

  it('de woonplaats: niet meer dat ze het besluit tegenhoudt', async () => {
    bff.routes[ZAAK] = ok({ ...jeugdzaakIngetrokken, woonplaats: jeugdzaak.woonplaats });
    open();

    await screen.findByRole('region', { name: 'Aanvraag' });
    expect(screen.queryByRole('region', { name: 'Eerst nodig' })).toBeNull();
    expect(screen.queryByText(/kan het besluit niet worden aangeboden/)).toBeNull();
  });
});
