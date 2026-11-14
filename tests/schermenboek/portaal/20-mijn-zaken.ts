import { ok, type Scherm } from '../scherm.ts';
import { eigenMeldingen, inwoner } from './voorbeelden.ts';

// Mijn zaken: de eigen meldingen van de inwoner, met status en uiterste datum.
export const scherm: Scherm = {
  titel: 'Mijn zaken',
  wie: inwoner,
  toestanden: [
    {
      naam: 'twee-meldingen',
      beschrijving: 'Twee eigen meldingen',
      adres: '/',
      bff: { 'GET /api/portaal/meldingen': ok(eigenMeldingen) },
      klaar: (pagina) => pagina.getByRole('list', { name: 'Uw meldingen' }),
    },
  ],
};
