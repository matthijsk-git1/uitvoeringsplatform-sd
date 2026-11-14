import { consulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { concept, geenVerslag, verstrekt } from '../../../apps/werkplek/src/voorbeelden/verslag.ts';
import { nietGevonden, ok, PEILDATUM, type Scherm } from '../scherm.ts';

// Het verslag van het onderzoek (W4): het concept lezen en opslaan, met de zeven onderwerpen a tot en met g en de
// wettekst als uitleg. Delen en correcties komen later (stap 3 en 4). De voorbeelden zijn die van de componenttests.
const PAD = '/api/meldingen/M-1/verslag';
const adres = `/meldingen/M-1/verslag?peildatum=${PEILDATUM}`;
const opgeslagen = `PUT ${PAD}`;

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
