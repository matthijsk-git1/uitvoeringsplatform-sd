import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, geweigerd, ok, type Route } from './test/nep-bff';
import { jeugdbesluitvormer, jeugdconsulent, jeugdteamleider } from './voorbeelden/ik';
import { briefNaVerwijzing } from './voorbeelden/jeugdbesluit-brief';
import { naVerwijzingTerVaststelling } from './voorbeelden/jeugdbesluit-ter-vaststelling';
import {
  bekendgemaaktNaVerwijzing,
  conceptNaVerwijzing,
  leegBesluitNaVerwijzing,
  teVersturenNaVerwijzing,
} from './voorbeelden/jeugdbesluit';
import { jeugddocumenten } from './voorbeelden/jeugddocumenten';
import { gezagNietVastgesteld, gezagsbronZwijgt, gezagVastgesteld } from './voorbeelden/jeugdgezag-opgevraagd';
import { jeugdteams, jeugdteamsNaVerwijzing } from './voorbeelden/jeugdteams';
import { geenJeugdverzoeken, jeugdverzoekenZonderZaak } from './voorbeelden/jeugdverzoeken';
import {
  legeVerwijzingstoets,
  verwijzingstoetsBuitenHetPlatform,
  verwijzingstoetsDieTegenhoudt,
  volledigeVerwijzingstoets,
} from './voorbeelden/jeugdverwijzingstoets';
import { jeugdwerkvoorraadNaVerwijzing } from './voorbeelden/jeugdwerkvoorraad';
import {
  jeugdzaakBuitenHetPlatform,
  jeugdzaakNaVerwijzingGeblokkeerd,
  jeugdzaakNaVerwijzingGetoetst,
  jeugdzaakNaVerwijzingInBehandeling,
  jeugdzaakNaVerwijzingTegengehouden,
} from './voorbeelden/jeugdzaak';
import { kaiNaVerwijzing } from './voorbeelden/jeugdzaakkop';

// Een zaak die met een verwijzing van een arts begon (R-110 tot en met R-114 van jeugd; ADR-0058): het overzicht, de toets, het besluit, de brieven en de
// verzoeken zonder zaak. Wat mag en wat er openstaat, beslist de API; hier wat het scherm vraagt, stuurt en toont.

const bff = gebruikNepBff();

const PAD = '/api/jeugd/aanvragen/JA-1';
const ZAAK = `GET ${PAD}`;
const GEZAG = `POST ${PAD}/gezag`;
const TOETS = `GET ${PAD}/verwijzing`;
const TOETS_OPSLAAN = `PUT ${PAD}/verwijzing`;
const BESLUIT = `GET ${PAD}/besluit`;
const BESLUIT_OPSLAAN = `PUT ${PAD}/besluit`;
const VERZOEKEN = 'GET /api/jeugd/verzoeken-zonder-zaak';

const open = (adres = '/jeugd/aanvragen/JA-1') => {
  window.history.replaceState({}, '', adres);
  render(<App />);
};
const verstuurd = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route);
const klik = async (naam: string) => fireEvent.click(await screen.findByRole('button', { name: naam }));
const kies = (groep: string, keuze: string) =>
  fireEvent.click(within(screen.getByRole('group', { name: groep })).getByRole('radio', { name: keuze }));
const eerstNodig = async () => (await screen.findByRole('region', { name: 'Eerst nodig' })).textContent;
const delen = () =>
  within(screen.getByRole('navigation', { name: /onderdelen|aanvraag/i }))
    .getAllByRole('link')
    .map((l) => l.textContent);

beforeEach(() => bff.ingelogd(jeugdconsulent));

describe('het overzicht na een verwijzing (R-111, R-114)', () => {
  it('toont het verzoek in plaats van een hulpvraag, en niets wat alleen bij een ouder past', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakNaVerwijzingInBehandeling);
    open();

    expect(await screen.findByText('Kind: Kai Synthetisch, 7 jaar · na een verwijzing')).toBeTruthy();
    expect(screen.getByText('Huisarts (Huisartsenpraktijk De Linde (synthetisch))')).toBeTruthy();
    expect(screen.getByText('2 uur per week')).toBeTruthy();
    expect(screen.getByText('DV-2027-77')).toBeTruthy();
    expect(screen.getByText('Antwoord aan de aanbieder uiterlijk')).toBeTruthy();
    expect(screen.getByText(/per post naar elke ouder met gezag/)).toBeTruthy();
    for (const weg of ['Hulpvraag', 'Berichten via het portaal', 'Toegang van de ouder']) {
      expect(screen.queryByText(weg), weg).toBeNull();
    }
    for (const knop of ['Ouder blokkeren', 'Woonplaats vastleggen', 'Uitkomst over de andere ouder vastleggen']) {
      expect(screen.queryByRole('button', { name: knop }), knop).toBeNull();
    }
    expect(delen()).toEqual(['Overzicht', 'Verwijzing', 'Documenten', 'Besluit']);
  });

  it('eerst nodig: de toets en het gezag, elk met de weg erheen', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakNaVerwijzingInBehandeling);
    open();

    const blok = await eerstNodig();
    expect(blok).toContain('de vragen over de woonplaats van het kind, de verwijzing van de arts en het contract');
    expect(blok).toContain('gezag nog niet opgevraagd');
    expect(screen.getByRole('link', { name: 'Naar de toets' }).getAttribute('href')).toBe(
      '/jeugd/aanvragen/JA-1/verwijzing',
    );
  });

  it.each([
    [gezagVastgesteld, 'Het gezag is vastgesteld. Bij Gezag staat wie de brief krijgt.'],
    [gezagNietVastgesteld, /het gezag staat niet vast/],
    [gezagsbronZwijgt, /De gezagsbron antwoordt niet/],
  ])('het gezag opvragen zegt hoe het afliep, en haalt de zaak opnieuw op', async (antwoord, tekst) => {
    bff.routes[ZAAK] = ok(jeugdzaakNaVerwijzingInBehandeling);
    bff.routes[GEZAG] = ok(antwoord);
    open();
    await klik('Gezag opvragen');

    expect(await screen.findByText(tekst)).toBeTruthy();
    expect(verstuurd(GEZAG)).toHaveLength(1);
    await waitFor(() => expect(verstuurd(ZAAK)).toHaveLength(2));
  });

  it('een weigering of een storing bij het opvragen', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakNaVerwijzingInBehandeling);
    bff.routes[GEZAG] = () => ({ status: 500 });
    open();
    await klik('Gezag opvragen');
    expect(await screen.findByText('Het gezag is niet opgevraagd. Probeer het opnieuw.')).toBeTruthy();

    bff.routes[GEZAG] = () => ({ status: 404 });
    await klik('Gezag opvragen');
    expect(await screen.findByText(/niet \(meer\) aan jou toegewezen\. Het gezag is niet opgevraagd/)).toBeTruthy();
  });

  it('staat alles vast, dan staat er wie de brief krijgt, en geen blok', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakNaVerwijzingGetoetst);
    open();

    expect(await screen.findByText('Olga Synthetisch')).toBeTruthy();
    expect(screen.getByText('Pim Synthetisch')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Eerst nodig' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Gezag opnieuw opvragen' })).toBeTruthy();
  });

  it('wat toekennen tegenhoudt, staat er één keer, ook als er een taak over is', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakNaVerwijzingTegengehouden);
    open();

    const blok = (await eerstNodig()) ?? '';
    expect(blok).toContain('zijn woonplaats in een andere gemeente');
    expect(blok).toContain('past niet binnen het contract');
    expect(blok).toContain('Een verzoek van een aanbieder afwijzen kan nog niet in dit systeem');
    expect(blok.match(/gezag vaststellen/gi)).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Gezag opnieuw opvragen' })).toHaveLength(1);
  });

  it('een blokkade noemt voor wie, en niet waarom', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakNaVerwijzingGeblokkeerd);
    open();

    expect(await eerstNodig()).toMatch(/Voor Pim Synthetisch geldt een blokkade/);
    expect(screen.queryByRole('button', { name: 'Blokkade opheffen' })).toBeNull();
  });

  it('buiten deze ronde staat alleen die taak er', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakBuitenHetPlatform);
    open();

    const blok = await eerstNodig();
    expect(blok).toContain('Handel haar buiten het systeem af');
    expect(blok).not.toContain('gezag');
    expect(screen.queryByText(/per post naar elke ouder met gezag/)).toBeNull();
  });
});

describe('de toets van de verwijzing (R-113)', () => {
  const SCHERM = '/jeugd/aanvragen/JA-1/verwijzing';
  const WOONPLAATS = 'Waar heeft het kind zijn woonplaats?';

  it('vraagt niet of de hulp nodig is, en toont wat het systeem weet', async () => {
    bff.routes[TOETS] = ok(legeVerwijzingstoets);
    open(SCHERM);

    expect(await screen.findByText(/geen vraag of de hulp nodig of passend is/)).toBeTruthy();
    expect(screen.getByText('De aanbieder levert dit product.')).toBeTruthy();
    expect(screen.getByText('Kind: Kai Synthetisch, 7 jaar · na een verwijzing')).toBeTruthy();
    expect(screen.getAllByRole('group')).toHaveLength(4);
  });

  it('bewaart de antwoorden met de versie, en toont wat eruit volgt', async () => {
    bff.routes[TOETS] = ok(legeVerwijzingstoets);
    bff.routes[TOETS_OPSLAAN] = ok(verwijzingstoetsDieTegenhoudt);
    open(SCHERM);
    await screen.findByRole('group', { name: WOONPLAATS });
    kies(WOONPLAATS, 'In deze gemeente');
    kies('Waarop rust dat?', 'Het woonadres van het kind');
    kies('Is er een verwijzing van een arts die mag verwijzen?', 'Ja');
    kies('Past het verzoek binnen het contract en de verordening?', 'Nee');
    fireEvent.change(screen.getByLabelText(/^Toelichting bij het contract/), {
      target: { value: 'Niet in het contract' },
    });
    await klik('Toets opslaan');

    expect(await screen.findByText('De toets is opgeslagen als versie 2.')).toBeTruthy();
    expect(screen.getByText(/past niet binnen het contract of de verordening/)).toBeTruthy();
    expect(verstuurd(TOETS_OPSLAAN)[0]?.body).toEqual({
      versie: 0,
      woonplaats: { uitkomst: 'in deze gemeente', grond: 'woonadres' },
      woonplaatsToelichting: '',
      verwijzing: true,
      verwijzingToelichting: '',
      contract: false,
      contractToelichting: 'Niet in het contract',
    });
  });

  it('onvolledig opslaan mag: wat leeg is, gaat als leeg mee', async () => {
    bff.routes[TOETS] = ok(legeVerwijzingstoets);
    bff.routes[TOETS_OPSLAAN] = ok({ ...legeVerwijzingstoets, versie: 1, opgeslagenOp: '2027-03-16T10:15:00.000Z' });
    open(SCHERM);
    await klik('Toets opslaan');

    await screen.findByText('De toets is opgeslagen als versie 1.');
    expect(verstuurd(TOETS_OPSLAAN)[0]?.body).toMatchObject({
      woonplaats: { uitkomst: '', grond: '' },
      verwijzing: null,
      contract: null,
    });
  });

  it('een fout staat bij het veld', async () => {
    bff.routes[TOETS] = ok(legeVerwijzingstoets);
    bff.routes[TOETS_OPSLAAN] = geweigerd(422, 'grond ontbreekt');
    open(SCHERM);
    await klik('Toets opslaan');

    expect(await screen.findByText('Kies waarop dat rust.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement?.id).toBe('toets-grond-keuze'));
  });

  it('een te lange toelichting: de fout staat bij elk veld dat te lang is', async () => {
    bff.routes[TOETS] = ok(legeVerwijzingstoets);
    bff.routes[TOETS_OPSLAAN] = geweigerd(422, 'toelichting te lang');
    open(SCHERM);
    const veld = await screen.findByLabelText(/^Toelichting bij de verwijzing/);
    fireEvent.change(veld, { target: { value: 'x'.repeat(2001) } });
    await klik('Toets opslaan');

    expect(await screen.findAllByText('Gebruik hoogstens 2000 tekens.')).toHaveLength(1);
    await waitFor(() => expect(document.activeElement).toBe(veld));
  });

  it('opgeslagen in een ander scherm: wat hier staat, blijft staan', async () => {
    bff.routes[TOETS] = ok(volledigeVerwijzingstoets);
    bff.routes[TOETS_OPSLAAN] = geweigerd(409, 'beoordeling veranderd');
    open(SCHERM);
    fireEvent.change(await screen.findByLabelText(/^Toelichting bij het contract/), {
      target: { value: 'Nog niet weg' },
    });
    await klik('Toets opslaan');

    expect(await screen.findByText(/intussen in een ander scherm opgeslagen/)).toBeTruthy();
    expect(screen.getByDisplayValue('Nog niet weg')).toBeTruthy();
  });

  it('buiten deze ronde valt er niets te toetsen; zonder toegang staat er niets over de zaak', async () => {
    bff.routes[TOETS] = ok(verwijzingstoetsBuitenHetPlatform);
    open(SCHERM);
    expect(await screen.findByText(/Handel haar buiten het systeem af/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Toets opslaan' })).toBeNull();
  });

  it('niet aan jou toegewezen, of niet met een verwijzing begonnen', async () => {
    open(SCHERM);
    expect((await screen.findByRole('alert')).textContent).toMatch(/niet met een verwijzing begonnen/);
  });
});

describe('het besluit na een verwijzing (R-114)', () => {
  const SCHERM = '/jeugd/aanvragen/JA-1/besluit';

  it('begint met wat er is gevraagd, kent alleen toekennen, en zegt wat er eerst moet', async () => {
    bff.routes[BESLUIT] = ok(leegBesluitNaVerwijzing);
    open(SCHERM);

    expect(await screen.findByText('Wat de aanbieder vroeg')).toBeTruthy();
    expect((screen.getByLabelText('Ingangsdatum') as HTMLInputElement).value).toBe('2027-03-22');
    expect(screen.queryByRole('group', { name: 'Wat besluit de gemeente?' })).toBeNull();
    for (const weg of ['Uitstel met instemming van de ouder', 'Om een aanvulling van de aanvraag vragen']) {
      expect(screen.queryByText(weg), weg).toBeNull();
    }
    expect(await eerstNodig()).toContain('Elke ouder met gezag krijgt een brief, en het staat nog niet vast');
    expect(screen.getByRole('link', { name: 'Naar de toets' })).toBeTruthy();
  });

  it('de consulent kan kiezen welke ouder meegaat naar de aanbieder', async () => {
    bff.routes[BESLUIT] = ok(conceptNaVerwijzing);
    bff.routes[BESLUIT_OPSLAAN] = ok({ ...conceptNaVerwijzing, versie: 2, gezagsdrager: 'p-pim' });
    open(SCHERM);
    fireEvent.change(await screen.findByLabelText(/^Welke ouder gaat als gezagsdrager mee/), {
      target: { value: 'p-pim' },
    });
    await klik('Concept opslaan');

    expect(await screen.findByText('Het concept is opgeslagen als versie 2.')).toBeTruthy();
    expect(verstuurd(BESLUIT_OPSLAAN)[0]?.body).toMatchObject({ uitkomst: 'toekenning', gezagsdrager: 'p-pim' });
  });

  it('een brief per ouder; pas als elke brief is geopend, kan de dag van versturen erin', async () => {
    const BRIEF = `POST ${PAD}/besluit/brief/p-pim`;
    bff.routes[BESLUIT] = ok(teVersturenNaVerwijzing);
    bff.routes[BRIEF] = () => {
      bff.routes[BESLUIT] = ok({
        ...teVersturenNaVerwijzing,
        verwijzing: teVersturenNaVerwijzing.verwijzing && {
          ...teVersturenNaVerwijzing.verwijzing,
          gezagsdragers: teVersturenNaVerwijzing.verwijzing.gezagsdragers.map((g) => ({
            ...g,
            briefGeopendOp: '2027-03-18T08:30:00.000Z',
          })),
        },
      });
      return ok({ ...briefNaVerwijzing, aan: 'Pim Synthetisch' })();
    };
    open(SCHERM);

    expect(await screen.findByText('Pim Synthetisch: brief nog niet geopend.')).toBeTruthy();
    expect(screen.queryByLabelText(/Verzonden op|dag/i)).toBeNull();
    await klik('Brief openen aan Pim Synthetisch');

    const papier = await screen.findByRole('article', { name: 'Besluit over jeugdhulp voor uw kind' });
    expect(papier.textContent).toContain('Aan: Pim Synthetisch');
    expect(papier.textContent).toContain('De aanbieder vroeg om 2 uur per week.');
    expect(papier.textContent).not.toMatch(/Olga|uw aanvraag/);
    expect(await screen.findByText(/^Pim Synthetisch: brief geopend op/)).toBeTruthy();
    expect(await screen.findByText(/Leg dit vast als de brief op de post is/)).toBeTruthy();
    expect(screen.getByRole('article')).toBeTruthy();
  });

  it('veranderde het gezag, dan gaat de brief niet open en haalt het scherm de ouders opnieuw op', async () => {
    bff.routes[BESLUIT] = ok(teVersturenNaVerwijzing);
    bff.routes[`POST ${PAD}/besluit/brief/p-pim`] = geweigerd(409, 'gezag veranderd');
    open(SCHERM);
    await klik('Brief openen aan Pim Synthetisch');

    expect((await screen.findByRole('alert')).textContent).toMatch(/nu geen gezag meer over het kind/);
    await waitFor(() => expect(verstuurd(BESLUIT)).toHaveLength(2));
  });

  it('bekendgemaakt: wat de aanbieder vroeg staat erbij als het besluit daarvan afwijkt', async () => {
    bff.routes[BESLUIT] = ok(bekendgemaaktNaVerwijzing);
    open(SCHERM);
    expect(await screen.findByText('De aanbieder vroeg om 2 uur per week.')).toBeTruthy();
  });
});

describe('vaststellen na een verwijzing (R-113, R-114)', () => {
  it('toont de toets, de afwijking en wie de brief krijgt, in plaats van de beoordeling', async () => {
    bff.ingelogd(jeugdbesluitvormer);
    bff.routes['GET /api/jeugd/besluiten/JA-1'] = ok(naVerwijzingTerVaststelling);
    open('/jeugd/besluiten/JA-1');

    expect(await screen.findByText('Verwezen door')).toBeTruthy();
    expect(screen.getByText('Huisarts')).toBeTruthy();
    expect(
      screen.getByText(/Het voorstel wijkt af van wat is gevraagd\..*De aanbieder vroeg om 2 uur per week\./),
    ).toBeTruthy();
    expect(screen.getByText('De brief van de huisarts zit bij de documenten. (synthetisch)')).toBeTruthy();
    expect(screen.getByText('Pim Synthetisch')).toBeTruthy();
    expect(screen.getByText(/Na een verwijzing krijgt elke ouder met gezag een brief\./)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Beoordeling' })).toBeNull();
    expect(screen.queryByText(/stemde niet in/)).toBeNull();
  });
});

describe('waar een zaak na een verwijzing nog meer te zien is', () => {
  it('de documenten: toevoegen kan, vrijgeven niet', async () => {
    bff.routes[`GET ${PAD}/documenten`] = ok({ ...jeugddocumenten, zaakkop: kaiNaVerwijzing });
    open('/jeugd/aanvragen/JA-1/documenten');

    expect(await screen.findByText(/Na een verwijzing zien de ouders niets in het portaal/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Vrijgeven/ })).toBeNull();
    expect(screen.queryByText('Ziet de ouder het?')).toBeNull();
  });

  it('de werkvoorraad zegt hoe de zaak begon', async () => {
    bff.routes['GET /api/jeugd/werkvoorraad'] = ok(jeugdwerkvoorraadNaVerwijzing);
    open('/jeugd');
    expect(await screen.findAllByText(/na een verwijzing$/)).toHaveLength(1);
  });

  const teamlijst = (zaken: unknown, verzoeken: Route) => {
    bff.ingelogd(jeugdteamleider);
    bff.routes['GET /api/jeugd/teams'] = ok(zaken);
    bff.routes[VERZOEKEN] = verzoeken;
    open('/jeugd/team');
  };

  it('de teamleider ziet hoe een zaak begon, en de verzoeken zonder zaak met waarom', async () => {
    teamlijst(jeugdteamsNaVerwijzing, ok(jeugdverzoekenZonderZaak));
    expect(await screen.findAllByText('Team Jeugd, na een verwijzing')).toHaveLength(1);
    const tabel = await screen.findByRole('table', { name: /Verzoeken van aanbieders/ });
    expect(within(tabel).getByText('De BRP kent het kind niet.')).toBeTruthy();
    expect(within(tabel).getByText('HK-1204')).toBeTruthy();
  });

  it('zijn er geen verzoeken zonder zaak, dan staat er niets', async () => {
    teamlijst(jeugdteams, ok(geenJeugdverzoeken));
    await waitFor(() => expect(verstuurd(VERZOEKEN)).toHaveLength(1));
    expect(screen.queryByText('Verzoeken zonder zaak')).toBeNull();
  });

  it('konden ze niet worden opgehaald, dan blijft de rest van het scherm staan', async () => {
    teamlijst(jeugdteams, () => ({ status: 500 }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/verzoeken van aanbieders zonder zaak/);
    expect(screen.getAllByText('2026-000041').length).toBeGreaterThan(0);
  });
});
