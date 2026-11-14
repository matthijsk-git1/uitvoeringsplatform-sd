import type { Page } from 'playwright';
import { gedeeld } from '../../../apps/werkplek/src/voorbeelden/delen.ts';
import { consulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { geenInstemming, legeOnderwerpen } from '../../../apps/werkplek/src/voorbeelden/niet-gedeeld.ts';
import { concept, geenVerslag, verstrekt, volledig } from '../../../apps/werkplek/src/voorbeelden/verslag.ts';
import { nietGevonden, ok, PEILDATUM, type Scherm } from '../scherm.ts';

// Het verslag van het onderzoek (W4): het concept lezen en opslaan, met de zeven onderwerpen a tot en met g en de
// wettekst als uitleg (stap 2), en delen met de inwoner met de weigeringen (stap 3). De correcties komen later
// (stap 4). De voorbeelden zijn die van de componenttests.
const PAD = '/api/meldingen/M-1/verslag';
const adres = `/meldingen/M-1/verslag?peildatum=${PEILDATUM}`;
const opgeslagen = `PUT ${PAD}`;
const delen = `POST ${PAD}/verstrekken`;

/** De knop Delen en dan Ja, delen. */
async function deel(pagina: Page): Promise<void> {
  await pagina.getByRole('button', { name: 'Delen met de inwoner' }).click();
  await pagina.getByRole('button', { name: 'Ja, delen' }).click();
}

export const scherm: Scherm = {
  titel: 'Verslag',
  wie: consulent,
  toestanden: [
    {
      naam: 'nog-geen-verslag',
      beschrijving: 'Nog geen verslag: de zeven lege onderwerpen met de wettekst',
      adres,
      bff: { [`GET ${PAD}`]: ok(geenVerslag) },
      klaar: (pagina) => pagina.getByRole('region', { name: 'Onderwerp g' }),
    },
    {
      naam: 'concept',
      beschrijving: 'Een concept: ingevuld, niet van toepassing met een reden, en leeg',
      adres,
      bff: { [`GET ${PAD}`]: ok(concept) },
      klaar: (pagina) => pagina.getByRole('textbox', { name: 'Reden onderwerp d' }),
    },
    {
      naam: 'opgeslagen',
      beschrijving: 'Na het opslaan, met een bevestiging',
      adres,
      bff: {
        [`GET ${PAD}`]: ok(concept),
        [opgeslagen]: ok({ ...concept, bijgewerkt: '2026-11-16T13:05:00.000Z' }),
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Opslaan' }).click(),
      klaar: (pagina) => pagina.getByRole('status').getByText('Het concept is opgeslagen.'),
    },
    {
      naam: 'niet-opgeslagen',
      beschrijving: 'Niet van toepassing zonder reden: de API weigert, de invoer blijft staan',
      adres,
      bff: {
        [`GET ${PAD}`]: ok(concept),
        [opgeslagen]: { status: 422, lichaam: { statusCode: 422, message: 'onderwerp f: reden ontbreekt' } },
      },
      async handeling(pagina) {
        await pagina.getByRole('checkbox', { name: 'Niet van toepassing onderwerp f' }).check();
        await pagina.getByRole('button', { name: 'Opslaan' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/reden ontbreekt/),
    },
    {
      naam: 'even-bezet',
      beschrijving: 'Even bezet (503, ADR-0033): opnieuw proberen',
      adres,
      bff: {
        [`GET ${PAD}`]: ok(concept),
        [opgeslagen]: { status: 503, lichaam: { statusCode: 503, message: 'Even bezet, probeer het zo opnieuw' } },
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Opslaan' }).click(),
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Even bezet/),
    },
    {
      naam: 'sessie-verlopen',
      beschrijving: 'De sessie is verlopen (401): de invoer blijft staan, opnieuw inloggen in een nieuw tabblad',
      adres,
      bff: { [`GET ${PAD}`]: ok(concept), [opgeslagen]: { status: 401 } },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Opslaan' }).click(),
      klaar: (pagina) => pagina.getByRole('alert').getByRole('link', { name: 'log opnieuw in in een nieuw tabblad' }),
    },
    {
      naam: 'delen-bevestigen',
      beschrijving: 'Een volledig verslag delen: eerst de vraag, want het kan niet terug',
      adres,
      bff: { [`GET ${PAD}`]: ok(volledig) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Delen met de inwoner' }).click(),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, delen' }),
    },
    {
      naam: 'na-het-delen',
      beschrijving: 'Na het delen: de versie en het tijdstip, en het formulier op slot',
      adres,
      bff: { [`GET ${PAD}`]: ok(volledig), [delen]: ok(gedeeld) },
      handeling: deel,
      klaar: (pagina) => pagina.getByRole('status').getByText(/^Het verslag is gedeeld met de inwoner/),
    },
    {
      naam: 'eerst-opslaan',
      beschrijving: 'Delen met wijzigingen die nog niet zijn opgeslagen: eerst opslaan, er gaat niets weg',
      adres,
      bff: { [`GET ${PAD}`]: ok(volledig) },
      async handeling(pagina) {
        await pagina
          .getByRole('textbox', { name: 'Inhoud onderwerp b' })
          .fill('Synthetisch: een tweede trapleuning en een beugel bij de voordeur.');
        await pagina.getByRole('button', { name: 'Delen met de inwoner' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^Sla het verslag eerst op/),
    },
    {
      naam: 'niet-gedeeld-leeg',
      beschrijving: 'Niet gedeeld: twee onderwerpen leeg, met de fout aan elk leeg veld',
      adres,
      bff: { [`GET ${PAD}`]: ok(concept), [delen]: { status: 422, lichaam: legeOnderwerpen } },
      handeling: deel,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/onderwerp f en g zijn leeg/),
    },
    {
      naam: 'niet-gedeeld-geen-instemming',
      beschrijving: 'Niet gedeeld: de inwoner stemde niet in met berichten via het portaal',
      adres,
      bff: { [`GET ${PAD}`]: ok(volledig), [delen]: { status: 422, lichaam: geenInstemming } },
      handeling: deel,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/niet ingestemd met berichten via het portaal/),
    },
    {
      naam: 'delen-even-bezet',
      beschrijving: 'Delen terwijl de melding even bezet is (503 met Retry-After, ADR-0033)',
      adres,
      bff: {
        [`GET ${PAD}`]: ok(volledig),
        [delen]: { status: 503, lichaam: { statusCode: 503 }, headers: { 'Retry-After': '2' } },
      },
      handeling: deel,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/over 2 seconden/),
    },
    {
      naam: 'al-gedeeld',
      beschrijving: 'Al gedeeld, bijvoorbeeld in een ander tabblad (409): opnieuw opgehaald, op slot',
      adres,
      bff: {
        [`GET ${PAD}`]: (eerder) => ok(eerder.includes(delen) ? verstrekt : volledig),
        [delen]: { status: 409, lichaam: { statusCode: 409, message: 'Het verslag is al verstrekt' } },
      },
      handeling: deel,
      klaar: (pagina) => pagina.getByRole('status').getByText(/^Het verslag was al gedeeld/),
    },
    {
      naam: 'gedeeld',
      beschrijving: 'Al gedeeld met de inwoner: te lezen, op slot',
      adres,
      bff: { [`GET ${PAD}`]: ok(verstrekt) },
      klaar: (pagina) => pagina.getByText(/Een nieuwe versie komt er alleen met een correctieverzoek/),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet gevonden of niet aan jou toegewezen',
      adres,
      bff: { [`GET ${PAD}`]: nietGevonden },
      klaar: (pagina) => pagina.getByRole('alert'),
    },
  ],
};
