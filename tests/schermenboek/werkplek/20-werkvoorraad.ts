import { consulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import {
  legeWerkvoorraad,
  werkvoorraadMetAlleTermijnstatussen,
} from '../../../apps/werkplek/src/voorbeelden/werkvoorraad.ts';
import { ok, PEILDATUM, type Scherm } from '../scherm.ts';

// De werkvoorraad van de consulent: de meldingen die aan jou zijn toegewezen, met de termijn (R-001 t/m R-004).
// De voorbeelden zijn die van de componenttests.
export const scherm: Scherm = {
  titel: 'Werkvoorraad',
  wie: consulent,
  toestanden: [
    {
      naam: 'vol',
      beschrijving: 'Vier meldingen, elk met een andere termijnstatus',
      adres: `/?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/werkvoorraad': ok(werkvoorraadMetAlleTermijnstatussen) },
      klaar: (pagina) => pagina.getByRole('table', { name: /Werkvoorraad/ }),
    },
    {
      naam: 'leeg',
      beschrijving: 'Niets aan jou toegewezen',
      adres: `/?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/werkvoorraad': ok(legeWerkvoorraad) },
      klaar: (pagina) => pagina.getByText('Er zijn geen meldingen aan jou toegewezen.'),
    },
  ],
};
