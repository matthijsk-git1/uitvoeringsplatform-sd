import { ok, type Scherm } from '../scherm.ts';
import { inwoner, sam } from './voorbeelden.ts';

// Melden, stap 1 van 3: de eigen gegevens uit de (gesimuleerde) BRP, niet te wijzigen (R-008).
export const scherm: Scherm = {
  titel: 'Melden',
  wie: inwoner,
  toestanden: [
    {
      naam: 'stap-1',
      beschrijving: 'Stap 1: uw gegevens',
      adres: '/melden',
      bff: { 'GET /api/portaal/mijn-gegevens': ok(sam) },
      klaar: (pagina) => pagina.getByText('Sam Jansen'),
    },
  ],
};
