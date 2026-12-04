import { eigenMeldingen, geenMeldingen } from '../../../apps/portaal/src/voorbeelden/eigen-meldingen.ts';
import { inwoner } from '../../../apps/portaal/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// Mijn zaken: de eigen meldingen van de inwoner, met status en uiterste datum.
const LIJST = 'GET /api/portaal/meldingen';

export const scherm: Scherm = {
  titel: 'Mijn zaken',
  wie: inwoner,
  toestanden: [
    {
      naam: 'twee-meldingen',
      beschrijving: 'Twee eigen meldingen',
      adres: '/',
      bff: { [LIJST]: ok(eigenMeldingen) },
      klaar: (pagina) => pagina.getByRole('list', { name: 'Uw meldingen' }),
    },
    {
      naam: 'geen-meldingen',
      beschrijving: 'Nog geen meldingen',
      adres: '/',
      bff: { [LIJST]: ok(geenMeldingen) },
      klaar: (pagina) => pagina.getByText('U heeft nog geen meldingen.'),
    },
    {
      naam: 'fout',
      beschrijving: 'De zaken konden niet worden opgehaald',
      adres: '/',
      bff: { [LIJST]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Uw zaken konden niet worden opgehaald/),
    },
  ],
};
