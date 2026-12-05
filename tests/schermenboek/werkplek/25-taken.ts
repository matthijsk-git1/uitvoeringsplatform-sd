import { consulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { geenTaken, takenVanElkeSoort } from '../../../apps/werkplek/src/voorbeelden/taken.ts';
import { ok, PEILDATUM, type Scherm } from '../scherm.ts';

// Mijn taken (W7): de open taken van de meldingen die aan jou zijn toegewezen, met soort, melding, aanleiding en sinds
// wanneer. De voorbeelden zijn die van de componenttests.
export const scherm: Scherm = {
  titel: 'Mijn taken',
  wie: consulent,
  toestanden: [
    {
      naam: 'vol',
      beschrijving: 'Een taak van elke soort, de oudste eerst',
      adres: `/taken?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/taken': ok(takenVanElkeSoort) },
      klaar: (pagina) => pagina.getByRole('table', { name: /^Mijn taken/ }),
    },
    {
      naam: 'leeg',
      beschrijving: 'Geen open taken',
      adres: `/taken?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/taken': ok(geenTaken) },
      klaar: (pagina) => pagina.getByText('Er zijn geen open taken bij de meldingen die aan jou zijn toegewezen.'),
    },
    {
      naam: 'fout',
      beschrijving: 'De taken konden niet worden opgehaald',
      adres: `/taken?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/taken': { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert'),
    },
  ],
};
