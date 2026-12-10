import { consulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import {
  legeWerkvoorraad,
  werkvoorraadMetAlleTermijnstatussen,
  werkvoorraadMetBeslistermijn,
} from '../../../apps/werkplek/src/voorbeelden/werkvoorraad.ts';
import { ok, PEILDATUM, type Scherm } from '../scherm.ts';

// De werkvoorraad van de consulent: de meldingen die aan jou zijn toegewezen, met de termijn (R-001 t/m R-004).
// De voorbeelden zijn die van de componenttests. Ook als het misgaat: de lijst is niet op te halen, of oppakken
// wacht te lang op de melding (503, ADR-0033); het scherm zegt dan dat het niet gelukt is.
const LIJST = 'GET /api/werkvoorraad';
const OPPAKKEN = 'POST /api/meldingen/M-3/oppakken';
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
      naam: 'met-beslistermijn',
      beschrijving: 'Een melding met een aanvraag: de beslistermijn loopt en de badge noemt haar (R-027)',
      adres: '/?peildatum=2026-11-23',
      bff: { 'GET /api/werkvoorraad': ok(werkvoorraadMetBeslistermijn) },
      klaar: (pagina) => pagina.getByText('beslistermijn: ruim, nog 8 dagen'),
    },
    {
      naam: 'leeg',
      beschrijving: 'Niets aan jou toegewezen',
      adres: `/?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/werkvoorraad': ok(legeWerkvoorraad) },
      klaar: (pagina) => pagina.getByText('Er zijn geen meldingen aan jou toegewezen.'),
    },
    {
      naam: 'fout',
      beschrijving: 'De werkvoorraad kon niet worden opgehaald',
      adres: `/?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/kon niet worden opgehaald/),
    },
    {
      naam: 'oppakken-even-bezet',
      beschrijving: 'Oppakken terwijl de melding even bezet is (503): niet gelukt, opnieuw proberen',
      adres: `/?peildatum=${PEILDATUM}`,
      bff: {
        [LIJST]: ok(werkvoorraadMetAlleTermijnstatussen),
        [OPPAKKEN]: { status: 503, headers: { 'Retry-After': '2' } },
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Oppakken melding M-3' }).click(),
      klaar: (pagina) => pagina.getByRole('status').getByText(/^Oppakken van melding M-3 is niet gelukt/),
    },
  ],
};
