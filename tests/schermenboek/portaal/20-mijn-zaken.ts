import {
  bijstandsformulier,
  geenBijstandsformulier,
} from '../../../apps/portaal/src/voorbeelden/bijstandsformulier.ts';
import {
  eigenBijstandsaanvragen,
  eigenBijstandsaanvragenDieWachten,
  geenBijstandsaanvragen,
} from '../../../apps/portaal/src/voorbeelden/eigen-bijstandsaanvragen.ts';
import {
  eigenJeugdaanvragen,
  eigenJeugdaanvragenMetEinde,
  geenJeugdaanvragen,
} from '../../../apps/portaal/src/voorbeelden/eigen-jeugdaanvragen.ts';
import {
  eigenMeldingen,
  geenMeldingen,
  metOudeMelding,
} from '../../../apps/portaal/src/voorbeelden/eigen-meldingen.ts';
import { inwoner } from '../../../apps/portaal/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// Mijn zaken: de eigen meldingen van de inwoner, met status en uiterste datum, en de aanvragen
// voor jeugdhulp voor een kind (R-039) en voor bijzondere bijstand (R-060 van inkomen).
const LIJST = 'GET /api/portaal/meldingen';
const JEUGD = 'GET /api/portaal/jeugd/aanvragen';
const BIJSTAND = 'GET /api/portaal/inkomen/aanvragen';
const FORMULIER = 'GET /api/portaal/inkomen/formulier';
/** De gemeente neemt geen aanvragen voor bijzondere bijstand aan en er zijn er geen: het deel staat er niet. */
const zonderBijstand = { [BIJSTAND]: ok(geenBijstandsaanvragen), [FORMULIER]: ok(geenBijstandsformulier) };

export const scherm: Scherm = {
  titel: 'Mijn zaken',
  wie: inwoner,
  toestanden: [
    {
      naam: 'twee-meldingen',
      beschrijving: 'Twee eigen meldingen',
      adres: '/',
      bff: { [LIJST]: ok(eigenMeldingen), [JEUGD]: ok(geenJeugdaanvragen), ...zonderBijstand },
      klaar: (pagina) => pagina.getByRole('list', { name: 'Uw meldingen' }),
    },
    {
      naam: 'met-oude-melding',
      beschrijving: 'Een oude melding waarvan de uiterste datum niet te bepalen is: "onbekend" (#505)',
      adres: '/',
      bff: { [LIJST]: ok(metOudeMelding), [JEUGD]: ok(geenJeugdaanvragen), ...zonderBijstand },
      klaar: (pagina) => pagina.getByText('onbekend'),
    },
    {
      naam: 'met-jeugdhulp',
      beschrijving: 'Een Wmo-melding van de ouder zelf en een aanvraag voor jeugdhulp voor een kind',
      adres: '/',
      bff: { [LIJST]: ok(eigenMeldingen), [JEUGD]: ok(eigenJeugdaanvragen), ...zonderBijstand },
      klaar: (pagina) => pagina.getByRole('list', { name: 'Uw aanvragen voor jeugdhulp' }),
    },
    {
      naam: 'jeugdhulp-niet-bereikbaar',
      beschrijving: 'De aanvragen voor jeugdhulp konden niet worden opgehaald; de meldingen staan er wel',
      adres: '/',
      bff: { [LIJST]: ok(eigenMeldingen), [JEUGD]: { status: 500 }, ...zonderBijstand },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/aanvragen voor jeugdhulp konden niet/),
    },
    {
      naam: 'jeugdzaken-geeindigd',
      beschrijving:
        'De ene zaak over jeugdhulp is gesloten, de andere aanvraag doorgestuurd (R-095 en R-096 van jeugd)',
      adres: '/',
      bff: { [LIJST]: ok(geenMeldingen), [JEUGD]: ok(eigenJeugdaanvragenMetEinde), ...zonderBijstand },
      klaar: (pagina) => pagina.getByText('Doorgestuurd op', { exact: true }),
    },
    {
      naam: 'met-bijzondere-bijstand',
      beschrijving: 'Een aanvraag voor bijzondere bijstand, en een link om er een te doen (R-060)',
      adres: '/',
      bff: {
        [LIJST]: ok(geenMeldingen),
        [JEUGD]: ok(geenJeugdaanvragen),
        [BIJSTAND]: ok(eigenBijstandsaanvragen),
        [FORMULIER]: ok(bijstandsformulier),
      },
      klaar: (pagina) => pagina.getByRole('list', { name: 'Uw aanvragen voor bijzondere bijstand' }),
    },
    {
      naam: 'bijzondere-bijstand-wacht-op-stukken',
      beschrijving: 'De gemeente wacht op stukken: de laatste dag om te beslissen is nog niet bekend (R-061)',
      adres: '/',
      bff: {
        [LIJST]: ok(geenMeldingen),
        [JEUGD]: ok(geenJeugdaanvragen),
        [BIJSTAND]: ok(eigenBijstandsaanvragenDieWachten),
        [FORMULIER]: ok(bijstandsformulier),
      },
      klaar: (pagina) => pagina.getByText('nog niet bekend, de gemeente wacht op uw stukken'),
    },
    {
      naam: 'bijzondere-bijstand-niet-bereikbaar',
      beschrijving: 'De aanvragen voor bijzondere bijstand konden niet worden opgehaald; de meldingen staan er wel',
      adres: '/',
      bff: {
        [LIJST]: ok(eigenMeldingen),
        [JEUGD]: ok(geenJeugdaanvragen),
        [BIJSTAND]: { status: 500 },
        [FORMULIER]: ok(bijstandsformulier),
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/aanvragen voor bijzondere bijstand konden niet/),
    },
    {
      naam: 'geen-meldingen',
      beschrijving: 'Nog geen meldingen',
      adres: '/',
      bff: { [LIJST]: ok(geenMeldingen), [JEUGD]: ok(geenJeugdaanvragen), ...zonderBijstand },
      klaar: (pagina) => pagina.getByText('U heeft nog geen meldingen.'),
    },
    {
      naam: 'fout',
      beschrijving: 'De zaken konden niet worden opgehaald',
      adres: '/',
      bff: { [LIJST]: { status: 500 }, [JEUGD]: ok(geenJeugdaanvragen), ...zonderBijstand },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Uw zaken konden niet worden opgehaald/),
    },
  ],
};
