import { jeugdbesluitvormer } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { geenJeugdbesluiten, jeugdbesluiten } from '../../../apps/werkplek/src/voorbeelden/jeugdbesluiten.ts';
import { ok, type Scherm } from '../scherm.ts';

// De besluiten van Jeugd die op vaststellen wachten (R-043 van jeugd): het startscherm van de jeugdbesluitvormer, zonder naam van
// het kind.

const LIJST = 'GET /api/jeugd/besluiten';

export const scherm: Scherm = {
  titel: 'Besluiten Jeugd',
  wie: jeugdbesluitvormer,
  toestanden: [
    {
      naam: 'vol',
      beschrijving: 'Twee besluiten, wat het eerst besloten moet zijn bovenaan',
      adres: '/',
      bff: { [LIJST]: ok(jeugdbesluiten) },
      klaar: (pagina) => pagina.getByRole('table', { name: /^Besluiten Jeugd/ }),
    },
    {
      naam: 'leeg',
      beschrijving: 'Er wacht niets',
      adres: '/jeugd/besluiten',
      bff: { [LIJST]: ok(geenJeugdbesluiten) },
      klaar: (pagina) => pagina.getByText('Er wacht geen besluit op vaststellen.'),
    },
    {
      naam: 'niet-opgehaald',
      beschrijving: 'De lijst is niet op te halen: een fout, geen lege lijst',
      adres: '/jeugd/besluiten',
      bff: { [LIJST]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/konden niet worden opgehaald/),
    },
  ],
};
