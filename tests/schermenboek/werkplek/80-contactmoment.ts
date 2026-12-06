import type { Page } from 'playwright';
import {
  NUMMER_ZONDER_ELFPROEF,
  ONBEKEND_BSN,
  TESTINWONERS,
} from '../../../apps/api/src/personen/adapters/testinwoners.ts';
import { anoniemContactmoment, contactmomentAanInwoner } from '../../../apps/werkplek/src/voorbeelden/contactmoment.ts';
import { geregistreerdeMelding } from '../../../apps/werkplek/src/voorbeelden/contactmomentmelding.ts';
import { consulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import type { Antwoord, Scherm } from '../scherm.ts';

// Het contactmoment (W8; R-019, R-VB2): vastleggen, anoniem of aan een inwoner die de gemeente kent, en registreren
// als melding. De voorbeelden zijn die van de componenttests. Het BSN staat in geen enkele afbeelding: het veld is
// leeg zodra het antwoord er is, en elke handeling met een BSN toetst dat voor de afbeelding (dreigingsmodel
// contactmoment, CM10). De nummers komen uit de tabel met testinwoners van de API: het eerste kent de gemeente, het
// tweede niet, en het derde is geen BSN (het haalt de elfproef niet).
const BSN_BEKEND = TESTINWONERS.kees.bsn;
const BSN_ONBEKEND = ONBEKEND_BSN;
const GEEN_BSN = NUMMER_ZONDER_ELFPROEF;

const VASTLEGGEN = 'POST /api/contactmomenten';
const REGISTREREN = `POST /api/contactmomenten/${contactmomentAanInwoner.id}/melding`;
const adres = '/contactmoment';

const aangemaakt = (lichaam: unknown): Antwoord => ({ status: 201, lichaam });
/** Te lang gewacht op een lock (ADR-0033, aanvulling 2026-12-05): 503 met na hoeveel seconden opnieuw. */
const bezet: Antwoord = { status: 503, headers: { 'Retry-After': '2' } };

/** Kiest het kanaal, vult zo nodig het BSN in en legt vast; wacht op het antwoord en toetst dat het veld leeg is. */
async function legVast(pagina: Page, kanaal: string, bsn?: string): Promise<void> {
  await pagina.getByRole('radio', { name: kanaal }).check();
  const veld = pagina.getByRole('textbox', { name: /BSN/ });
  if (bsn !== undefined) await veld.fill(bsn);
  await pagina.getByRole('button', { name: 'Contactmoment vastleggen' }).click();
  await pagina.getByRole('status').or(pagina.getByRole('alert')).filter({ hasText: /\S/ }).first().waitFor();
  if ((await veld.inputValue()) !== '') throw new Error('het BSN staat na het antwoord nog in het veld');
}

export const scherm: Scherm = {
  titel: 'Contactmoment',
  wie: consulent,
  toestanden: [
    {
      naam: 'leeg',
      beschrijving: 'Het lege formulier, met de uitleg en de doelbalk',
      adres,
      klaar: (pagina) => pagina.getByRole('button', { name: 'Contactmoment vastleggen' }),
    },
    {
      naam: 'zonder-kanaal',
      beschrijving: 'Vastleggen zonder kanaal: een fout bij het kanaal, geen verzoek',
      adres,
      handeling: (pagina) => pagina.getByRole('button', { name: 'Contactmoment vastleggen' }).click(),
      klaar: (pagina) => pagina.getByText('Kies het kanaal.'),
    },
    {
      naam: 'anoniem-vastgelegd',
      beschrijving: 'Anoniem vastgelegd: geen knop, met de uitleg dat de inwoner zelf meldt',
      adres,
      bff: { [VASTLEGGEN]: aangemaakt(anoniemContactmoment) },
      handeling: (pagina) => legVast(pagina, 'Balie'),
      klaar: (pagina) => pagina.getByText(/Een anoniem contactmoment kan geen melding worden/),
    },
    {
      naam: 'aan-inwoner-vastgelegd',
      beschrijving: 'Vastgelegd bij een inwoner die de gemeente kent: niet wie, met de knop registreren als melding',
      adres,
      bff: { [VASTLEGGEN]: aangemaakt(contactmomentAanInwoner) },
      handeling: (pagina) => legVast(pagina, 'Telefoon', BSN_BEKEND),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Registreren als melding' }),
    },
    {
      naam: 'bsn-geweigerd',
      beschrijving: 'Een BSN dat de gemeente niet kent: de vaste zin, het veld leeg, het kanaal blijft',
      adres,
      bff: {
        [VASTLEGGEN]: {
          status: 422,
          lichaam: {
            statusCode: 422,
            message: 'de gemeente kent deze persoon niet; leg het contactmoment anoniem vast',
          },
        },
      },
      handeling: (pagina) => legVast(pagina, 'E-mail', BSN_ONBEKEND),
      klaar: (pagina) => pagina.getByRole('alert'),
    },
    {
      naam: 'bsn-ongeldig',
      beschrijving: 'Negen cijfers die geen BSN zijn (de elfproef): de API weigert de invoer, het veld is leeg',
      adres,
      bff: { [VASTLEGGEN]: { status: 400, lichaam: { statusCode: 400, message: 'Ongeldig contactmoment' } } },
      handeling: (pagina) => legVast(pagina, 'Telefoon', GEEN_BSN),
      klaar: (pagina) => pagina.getByRole('alert'),
    },
    {
      naam: 'geregistreerd',
      beschrijving: 'Geregistreerd als melding: nummer, meldingsdatum en dat de melding wordt verdeeld',
      adres,
      bff: { [VASTLEGGEN]: aangemaakt(contactmomentAanInwoner), [REGISTREREN]: aangemaakt(geregistreerdeMelding) },
      async handeling(pagina) {
        await legVast(pagina, 'Telefoon', BSN_BEKEND);
        await pagina.getByRole('button', { name: 'Registreren als melding' }).click();
      },
      klaar: (pagina) => pagina.getByRole('region', { name: 'Geregistreerd als melding' }),
    },
    {
      naam: 'vastleggen-even-bezet',
      beschrijving: 'Vastleggen terwijl het even bezet is (503): niet vastgelegd, met wanneer opnieuw; het veld leeg',
      adres,
      bff: { [VASTLEGGEN]: bezet },
      handeling: (pagina) => legVast(pagina, 'Telefoon', BSN_BEKEND),
      klaar: (pagina) => pagina.getByRole('alert').getByText('Het is even bezet. Probeer het over 2 seconden opnieuw.'),
    },
    {
      naam: 'registreren-even-bezet',
      beschrijving: 'Registreren als melding terwijl het even bezet is (503): de knop blijft, met wanneer opnieuw',
      adres,
      bff: { [VASTLEGGEN]: aangemaakt(contactmomentAanInwoner), [REGISTREREN]: bezet },
      async handeling(pagina) {
        await legVast(pagina, 'Telefoon', BSN_BEKEND);
        await pagina.getByRole('button', { name: 'Registreren als melding' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText('Het is even bezet. Probeer het over 2 seconden opnieuw.'),
    },
    {
      naam: 'al-een-melding',
      beschrijving: 'Registreren als melding, maar het contactmoment is al een melding: geen knop meer',
      adres,
      bff: {
        [VASTLEGGEN]: aangemaakt(contactmomentAanInwoner),
        [REGISTREREN]: { status: 409, lichaam: { statusCode: 409, message: 'Het contactmoment is al een melding' } },
      },
      async handeling(pagina) {
        await legVast(pagina, 'Telefoon', BSN_BEKEND);
        await pagina.getByRole('button', { name: 'Registreren als melding' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText('Dit contactmoment is al een melding.'),
    },
  ],
};
