import { ok, type Scherm } from '../scherm.ts';
import { inwoner, kees } from './voorbeelden.ts';

// Melden, stap 1 van 3: de eigen gegevens uit de (gesimuleerde) BRP, niet te wijzigen (R-008).
export const scherm: Scherm = {
  titel: 'Melden',
  wie: inwoner,
  toestanden: [
    {
      naam: 'stap-1',
      beschrijving: 'Stap 1: uw gegevens',
      adres: '/melden',
      bff: { 'GET /api/portaal/mijn-gegevens': ok(kees) },
      klaar: (pagina) => pagina.getByText(`${kees.voornamen} ${kees.achternaam}`),
    },
  ],
};
