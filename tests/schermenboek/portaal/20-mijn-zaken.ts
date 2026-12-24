import { eigenJeugdaanvragen, geenJeugdaanvragen } from '../../../apps/portaal/src/voorbeelden/eigen-jeugdaanvragen.ts';
import {
  eigenMeldingen,
  geenMeldingen,
  metOudeMelding,
} from '../../../apps/portaal/src/voorbeelden/eigen-meldingen.ts';
import { inwoner } from '../../../apps/portaal/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// Mijn zaken: de eigen meldingen van de inwoner, met status en uiterste datum, en de aanvragen
// voor jeugdhulp voor een kind (R-039).
const LIJST = 'GET /api/portaal/meldingen';
const JEUGD = 'GET /api/portaal/jeugd/aanvragen';

export const scherm: Scherm = {
  titel: 'Mijn zaken',
  wie: inwoner,
  toestanden: [
    {
      naam: 'twee-meldingen',
      beschrijving: 'Twee eigen meldingen',
      adres: '/',
      bff: { [LIJST]: ok(eigenMeldingen), [JEUGD]: ok(geenJeugdaanvragen) },
      klaar: (pagina) => pagina.getByRole('list', { name: 'Uw meldingen' }),
    },
    {
      naam: 'met-oude-melding',
      beschrijving: 'Een oude melding waarvan de uiterste datum niet te bepalen is: "onbekend" (#505)',
      adres: '/',
      bff: { [LIJST]: ok(metOudeMelding), [JEUGD]: ok(geenJeugdaanvragen) },
      klaar: (pagina) => pagina.getByText('onbekend'),
    },
    {
      naam: 'met-jeugdhulp',
      beschrijving: 'Een Wmo-melding van de ouder zelf en een aanvraag voor jeugdhulp voor een kind',
      adres: '/',
      bff: { [LIJST]: ok(eigenMeldingen), [JEUGD]: ok(eigenJeugdaanvragen) },
      klaar: (pagina) => pagina.getByRole('list', { name: 'Uw aanvragen voor jeugdhulp' }),
    },
    {
      naam: 'jeugdhulp-niet-bereikbaar',
      beschrijving: 'De aanvragen voor jeugdhulp konden niet worden opgehaald; de meldingen staan er wel',
      adres: '/',
      bff: { [LIJST]: ok(eigenMeldingen), [JEUGD]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/aanvragen voor jeugdhulp konden niet/),
    },
    {
      naam: 'geen-meldingen',
      beschrijving: 'Nog geen meldingen',
      adres: '/',
      bff: { [LIJST]: ok(geenMeldingen), [JEUGD]: ok(geenJeugdaanvragen) },
      klaar: (pagina) => pagina.getByText('U heeft nog geen meldingen.'),
    },
    {
      naam: 'fout',
      beschrijving: 'De zaken konden niet worden opgehaald',
      adres: '/',
      bff: { [LIJST]: { status: 500 }, [JEUGD]: ok(geenJeugdaanvragen) },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Uw zaken konden niet worden opgehaald/),
    },
  ],
};
