import type { Page } from 'playwright';
import { jeugdteamleider } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { naarJelle } from '../../../apps/werkplek/src/voorbeelden/jeugd-toegewezen.ts';
import {
  geenJeugdteams,
  groteJeugdteams,
  jeugdteams,
  jeugdteamsNaVerwijzing,
  jeugdteamsMetEmailsignaal,
  jeugdteamZonderWerk,
} from '../../../apps/werkplek/src/voorbeelden/jeugdteams.ts';
import { geenJeugdverzoeken, jeugdverzoekenZonderZaak } from '../../../apps/werkplek/src/voorbeelden/jeugdverzoeken.ts';
import { type Antwoord, ok, type Scherm } from '../scherm.ts';

// De teamwerkvoorraad van de jeugdteamleider (R-041 van jeugd): de aanvragen van alle eigen Jeugdteams met hun termijn, stand en consulent,
// zonder kind, ouder, voorziening of hulpvraag en zonder link. Toewijzen en herverdelen gaan met het formulier van de Wmo;
// de eerste keer toewijzen vraagt geen reden.

const TEAMS = 'GET /api/jeugd/teams';
const VERZOEKEN = 'GET /api/jeugd/verzoeken-zonder-zaak';
const TOEWIJZEN = `POST /api/jeugd/aanvragen/${naarJelle.id}/toewijzen`;
const HERVERDELEN = 'POST /api/jeugd/aanvragen/JA-2/toewijzen';

/** De lijst; na het toewijzen ligt 2026-000041 bij Jelle. */
const lijst = (eerder: readonly string[]): Antwoord =>
  ok(
    eerder.includes(TOEWIJZEN)
      ? jeugdteams.map((team) => ({
          ...team,
          aanvragen: team.aanvragen.map((a) =>
            a.id === naarJelle.id ? { ...a, stand: 'toegewezen', consulent: naarJelle.consulent } : a,
          ),
        }))
      : jeugdteams,
  );

const toewijzen = (pagina: Page) => pagina.getByRole('form', { name: 'Aanvraag 2026-000041 toewijzen' });
const herverdelen = (pagina: Page) => pagina.getByRole('form', { name: 'Aanvraag 2026-000042 herverdelen' });
const openToewijzen = (pagina: Page) => pagina.getByRole('button', { name: 'Toewijzen aanvraag 2026-000041' }).click();
const openHerverdelen = (pagina: Page) =>
  pagina.getByRole('button', { name: 'Herverdelen aanvraag 2026-000042' }).click();

/** Wijst 2026-000041 toe aan Jelle. */
async function wijsToe(pagina: Page): Promise<void> {
  await openToewijzen(pagina);
  await toewijzen(pagina).getByRole('combobox', { name: 'Consulent' }).selectOption(naarJelle.consulent);
  await toewijzen(pagina).getByRole('button', { name: 'Bevestigen' }).click();
}

const TOESTANDEN: Scherm['toestanden'] = [
  {
    naam: 'vol',
    beschrijving: 'Eén team: 2026-000042 in behandeling bij Jasmijn, 2026-000041 nog niet toegewezen',
    adres: '/',
    bff: { [TEAMS]: ok(jeugdteams) },
    klaar: (pagina) => pagina.getByRole('table', { name: /^Teamwerkvoorraad Jeugd/ }),
  },
  {
    naam: 'lange-lijst',
    beschrijving: 'Twee teams in één lijst, met zoeken, filters en vijftien regels per pagina',
    adres: '/',
    bff: { [TEAMS]: ok(groteJeugdteams) },
    klaar: (pagina) => pagina.getByText('1 tot en met 15 van 20'),
  },
  {
    naam: 'na-verwijzing',
    beschrijving:
      'Een zaak die met een verwijzing begon, en onder de lijst de verzoeken van aanbieders waar geen zaak van kwam (R-110)',
    adres: '/',
    bff: { [TEAMS]: ok(jeugdteamsNaVerwijzing), [VERZOEKEN]: ok(jeugdverzoekenZonderZaak) },
    klaar: (pagina) => pagina.getByRole('table', { name: /^Verzoeken van aanbieders/ }),
  },
  {
    naam: 'niet-toegewezen-buiten-selectie',
    beschrijving:
      'Toegewezen vanuit het filter Niet toegewezen: de aanvraag valt buiten de selectie, met de weg erheen',
    adres: '/',
    bff: { [TEAMS]: lijst, [TOEWIJZEN]: ok(naarJelle) },
    async handeling(pagina) {
      await pagina.getByRole('combobox', { name: 'Consulent' }).selectOption('niemand');
      await wijsToe(pagina);
    },
    klaar: (pagina) => pagina.getByRole('button', { name: 'Toon 2026-000041 in de lijst' }),
  },
  {
    naam: 'email-niet-verstuurd',
    beschrijving: 'Bij één aanvraag is de e-mail na 48 uur nog niet weg: het signaal boven de teams',
    adres: '/',
    bff: { [TEAMS]: ok(jeugdteamsMetEmailsignaal) },
    klaar: (pagina) => pagina.getByText('Bij 1 aanvraag is de e-mail na 48 uur nog niet verstuurd.'),
  },
  {
    naam: 'toewijzen',
    beschrijving: 'Het formulier onder 2026-000041: alleen de consulent, geen reden',
    adres: '/',
    bff: { [TEAMS]: ok(jeugdteams) },
    handeling: openToewijzen,
    klaar: toewijzen,
  },
  {
    naam: 'toegewezen',
    beschrijving: '2026-000041 toegewezen aan Jelle: de bevestiging, en de lijst opnieuw opgehaald',
    adres: '/',
    bff: { [TEAMS]: lijst, [TOEWIJZEN]: ok(naarJelle) },
    handeling: wijsToe,
    klaar: (pagina) => pagina.getByRole('status').getByText(/Jelle Synthetisch/),
  },
  {
    naam: 'herverdelen',
    beschrijving: 'Het formulier onder 2026-000042: met een reden, uit dezelfde lijst als bij de Wmo',
    adres: '/',
    bff: { [TEAMS]: ok(jeugdteams) },
    handeling: openHerverdelen,
    klaar: herverdelen,
  },
  {
    naam: 'ander-team',
    beschrijving: 'De aanvraag naar een ander Jeugdteam: altijd met een reden, ook als nog niemand haar heeft',
    adres: '/',
    bff: { [TEAMS]: ok(jeugdteams) },
    async handeling(pagina) {
      await openToewijzen(pagina);
      await toewijzen(pagina).getByRole('radio', { name: 'Naar een ander team' }).check();
      await toewijzen(pagina).getByRole('combobox', { name: 'Team' }).selectOption('jeugd-oost');
    },
    klaar: (pagina) => toewijzen(pagina).getByRole('combobox', { name: 'Reden' }),
  },
  {
    naam: 'zonder-reden',
    beschrijving: 'Herverdelen zonder reden: de API weigert (422) en dat staat bij het veld',
    adres: '/',
    bff: {
      [TEAMS]: ok(jeugdteams),
      [HERVERDELEN]: {
        status: 422,
        lichaam: {
          message: 'Ongeldige invoer: reden ontbreekt',
          error: 'Unprocessable Entity',
          statusCode: 422,
          reden: 'reden ontbreekt',
        },
      },
    },
    async handeling(pagina) {
      await openHerverdelen(pagina);
      await herverdelen(pagina).getByRole('combobox', { name: 'Consulent' }).selectOption(naarJelle.consulent);
      await herverdelen(pagina).getByRole('button', { name: 'Bevestigen' }).click();
    },
    klaar: (pagina) => herverdelen(pagina).getByText('Kies een reden.', { exact: true }),
  },
  {
    naam: 'geweigerd',
    beschrijving: 'Geweigerd op toegang (404): geen teamleider meer van het team, of de consulent zit er niet meer in',
    adres: '/',
    bff: { [TEAMS]: ok(jeugdteams), [TOEWIJZEN]: { status: 404 } },
    handeling: wijsToe,
    klaar: (pagina) => pagina.getByRole('alert'),
  },
  {
    naam: 'zonder-werk',
    beschrijving: 'Er liggen geen aanvragen bij het team',
    adres: '/',
    bff: { [TEAMS]: ok(jeugdteamZonderWerk) },
    klaar: (pagina) => pagina.getByText('Er liggen geen aanvragen bij jouw teams.'),
  },
  {
    naam: 'geen-team',
    beschrijving: 'Van geen Jeugdteam teamleider',
    adres: '/',
    bff: { [TEAMS]: ok(geenJeugdteams) },
    klaar: (pagina) => pagina.getByText(/^Je bent van geen enkel Jeugdteam teamleider/),
  },
  {
    naam: 'niet-opgehaald',
    beschrijving: 'De lijst is niet op te halen',
    adres: '/',
    bff: { [TEAMS]: { status: 500 } },
    klaar: (pagina) => pagina.getByRole('alert').getByText(/kon niet worden opgehaald/),
  },
];

export const scherm: Scherm = {
  titel: 'Teamwerkvoorraad Jeugd',
  wie: jeugdteamleider,
  // Het scherm vraagt altijd ook om de verzoeken zonder zaak; meestal zijn die er niet.
  toestanden: TOESTANDEN.map((t) => ({ ...t, bff: { [VERZOEKEN]: ok(geenJeugdverzoeken), ...t.bff } })),
};
