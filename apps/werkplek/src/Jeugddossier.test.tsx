import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { jeugdconsulent } from './voorbeelden/ik';
import {
  jeugdzaak,
  jeugdzaakGesloten,
  jeugdzaakGeslotenZonderCategorie,
  jeugdzaakInBehandeling,
  jeugdzaakLaatAntwoord,
  jeugdzaakMailOnderweg,
  jeugdzaakTeSluiten,
  jeugdzaakToewijzingWacht,
} from './voorbeelden/jeugdzaak';

// Het dossier sluiten en bewaren (R-046 van jeugd): of het kan en hoe lang het blijft, zegt de API; hier wat het scherm toont,
// vraagt en stuurt.

const bff = gebruikNepBff();

const PAD = '/api/jeugd/aanvragen/JA-1';
const ZAAK = `GET ${PAD}`;
const SLUITEN = `POST ${PAD}/sluiten`;
const KNOP = 'Dossier sluiten';
const JA = 'Ja, dossier sluiten';

const open = () => {
  window.history.replaceState({}, '', '/jeugd/aanvragen/JA-1');
  render(<App />);
};
const geweigerd =
  (reden: string, extra: object = {}): Route =>
  () => ({ status: 409, lichaam: { message: 'Geweigerd', statusCode: 409, reden, ...extra } });
const verstuurd = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route);
const klik = async (naam: string) => fireEvent.click(await screen.findByRole('button', { name: naam }));
const knop = (naam: string | RegExp) => screen.queryByRole('button', { name: naam });
/** Wat er in de lijst met gegevens achter dit woord staat. */
const gegeven = (naam: string) => screen.getByText(naam, { selector: 'dt' }).nextElementSibling?.textContent;

beforeEach(() => bff.ingelogd(jeugdconsulent));

describe('zolang het dossier open is', () => {
  it.each([
    ['nog geen besluit', jeugdzaakInBehandeling, ['Het besluit is nog niet bekendgemaakt.']],
    [
      'het bericht wacht op het gezag',
      jeugdzaakToewijzingWacht,
      ['De aanbieder heeft de toewijzing nog niet, of heeft nog niet geantwoord.', 'Er staat nog een taak open.'],
    ],
    [
      'de mail is nog niet weg',
      jeugdzaakMailOnderweg,
      ['De e-mail aan de ouder over een bericht is nog niet verstuurd.'],
    ],
  ])('%s: wat er openstaat, en geen knop', async (_, zaak, punten) => {
    bff.routes[ZAAK] = ok(zaak);
    open();

    const lijst = (await screen.findByText('Sluiten kan nog niet:')).nextElementSibling as HTMLElement;
    expect(
      within(lijst)
        .getAllByRole('listitem')
        .map((punt) => punt.textContent),
    ).toEqual(punten);
    expect(knop(KNOP)).toBeNull();
    expect(screen.queryByText('Vroegste dag van vernietigen')).toBeNull();
  });

  it('niets meer open, maar na herverdelen nog niet opgepakt: eerst oppakken', async () => {
    bff.routes[ZAAK] = ok({ ...jeugdzaakTeSluiten, stand: jeugdzaak.stand });
    open();

    await screen.findByText('Sluiten kan pas als je de aanvraag hebt opgepakt.');
    expect(knop(KNOP)).toBeNull();
    expect(knop('Oppakken aanvraag 2026-000041')).toBeTruthy();
  });

  it('eerst bevestigen, dan pas sluiten; daarna staat er hoe lang het blijft', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakTeSluiten);
    bff.routes[SLUITEN] = () => {
      bff.routes[ZAAK] = ok(jeugdzaakGesloten);
      return { status: 200, lichaam: { id: 'JA-1', stand: 'gesloten' } };
    };
    open();
    await klik(KNOP);
    expect(screen.getByText(/^Dit kan niet worden teruggedraaid\./)).toBeTruthy();
    expect(gegeven('Bezwaar kan tot en met')).toBe('5 april 2027');
    expect(verstuurd(SLUITEN)).toEqual([]);
    await klik(JA);

    expect(await screen.findByText(/^Het dossier is gesloten\. De bewaartermijn staat/)).toBeTruthy();
    expect(verstuurd(SLUITEN)).toHaveLength(1);
    expect(verstuurd(ZAAK)).toHaveLength(2);
    expect(await screen.findByText(/^Het dossier is gesloten op 22 maart 2027 om 10:15\./)).toBeTruthy();
    expect(knop(KNOP)).toBeNull();
  });

  it('annuleren stuurt niets, en de focus gaat terug naar de knop', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakTeSluiten);
    open();
    await klik(KNOP);
    await klik('Annuleren');

    expect(verstuurd(SLUITEN)).toEqual([]);
    expect(document.activeElement).toBe(knop(KNOP));
  });

  it('intussen kwam er iets bij (409): niet gesloten, en het scherm toont wat', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakTeSluiten);
    bff.routes[SLUITEN] = () => {
      bff.routes[ZAAK] = ok(jeugdzaakMailOnderweg);
      return geweigerd('er staat nog iets open', { openstaand: ['mail niet verstuurd'] })({});
    };
    open();
    await klik(KNOP);
    await klik(JA);

    expect(
      await screen.findByText(
        'Het dossier is niet gesloten. Er staat nog iets open. Bij Dossier en bewaren staat wat.',
      ),
    ).toBeTruthy();
    expect(await screen.findByText('De e-mail aan de ouder over een bericht is nog niet verstuurd.')).toBeTruthy();
    expect(knop(JA)).toBeNull();
  });
});

describe('na het sluiten', () => {
  it('de categorie, de grondslag en de vroegste dag, en niets om te veranderen behalve de toegang van de ouder', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakGesloten);
    open();
    await screen.findByText(/^Het dossier is gesloten op/);

    expect(gegeven('Stand')).toBe('gesloten');
    expect(gegeven('Categorie')).toBe('8.1.2 Individuele jeugdhulpvoorziening verstrekt');
    expect(gegeven('Grondslag')).toBe('Selectielijst gemeenten 2020, 8.1.2');
    expect(gegeven('Bewaartermijn')).toBe('20 jaar');
    expect(gegeven('Laatste wijziging')).toBe('22 maart 2027');
    expect(gegeven('Vroegste dag van vernietigen')).toBe('30 september 2047');
    expect(knop(/vastleggen|versturen|Oppakken/)).toBeNull();
    expect(knop('Ouder blokkeren')).toBeTruthy();
  });

  it('zonder einddatum van de toekenning is er geen vroegste dag', async () => {
    const { bewaring } = jeugdzaakGesloten.dossier;
    if (bewaring === null || bewaring === 'geen categorie') throw new Error('Het voorbeeld heeft geen categorie');
    bff.routes[ZAAK] = ok({
      ...jeugdzaakGesloten,
      dossier: { ...jeugdzaakGesloten.dossier, bewaring: { ...bewaring, vroegsteDagVanVernietigen: null } },
    });
    open();
    await screen.findByText(/^Het dossier is gesloten op/);

    expect(gegeven('Vroegste dag van vernietigen')).toMatch(/^niet te bepalen/);
  });

  it('zonder categorie: geen termijn, en dat staat er', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakGeslotenZonderCategorie);
    open();

    expect(await screen.findByText(/^Geen categorie: de gemeente heeft voor Jeugd geen bewaartermijn/)).toBeTruthy();
    expect(screen.queryByText('Vroegste dag van vernietigen')).toBeNull();
  });

  it('een laat antwoord van de aanbieder: één taak, en die sluit de consulent af', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakLaatAntwoord);
    bff.routes[`POST ${PAD}/taken/afhandelen`] = () => {
      bff.routes[ZAAK] = ok(jeugdzaakGesloten);
      return { status: 200, lichaam: { id: 'JA-1', taak: 'retourbericht na sluiten' } };
    };
    open();
    await klik('Taak afhandelen: Antwoord na het sluiten');

    expect(await screen.findByText('De taak "Antwoord na het sluiten" is afgehandeld.')).toBeTruthy();
    expect(verstuurd(`POST ${PAD}/taken/afhandelen`)[0]?.body).toEqual({ taak: 'retourbericht na sluiten' });
    expect(knop(/^Taak afhandelen/)).toBeNull();
  });

  it('een ander scherm probeert nog iets (409, dossier gesloten): dat zegt het scherm', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakInBehandeling);
    bff.routes[`POST ${PAD}/woonplaats`] = geweigerd('dossier gesloten');
    open();
    await klik('Woonplaats vastleggen');
    await klik('Vastleggen');

    expect(
      await screen.findByText('De woonplaats is niet vastgelegd. Het dossier is gesloten. Er kan niets meer bij.'),
    ).toBeTruthy();
  });
});
