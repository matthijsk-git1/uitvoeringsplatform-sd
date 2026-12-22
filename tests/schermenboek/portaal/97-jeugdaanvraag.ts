import { inwoner } from '../../../apps/portaal/src/voorbeelden/ik.ts';
import { jeugdaanvraag } from '../../../apps/portaal/src/voorbeelden/jeugdaanvraag.ts';
import { nietGevonden, ok, type Scherm } from '../scherm.ts';

// Eén eigen aanvraag voor jeugdhulp (R-039).
const adres = `/jeugd/aanvragen/${jeugdaanvraag.id}`;
const AANVRAAG = `GET /api/portaal/jeugd/aanvragen/${jeugdaanvraag.id}`;

export const scherm: Scherm = {
  titel: 'Aanvraag voor jeugdhulp',
  wie: inwoner,
  toestanden: [
    {
      naam: 'aanvraag',
      beschrijving: 'Voor wie, wat, de hulpvraag en de uiterste beslisdatum',
      adres,
      bff: { [AANVRAAG]: ok(jeugdaanvraag) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: `Jeugdhulp voor ${jeugdaanvraag.voornaam}` }),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Bestaat niet, of deze ouder mag nu niet meekijken (404)',
      adres,
      bff: { [AANVRAAG]: nietGevonden },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Aanvraag niet gevonden' }),
    },
    {
      naam: 'fout',
      beschrijving: 'De aanvraag kon niet worden opgehaald',
      adres,
      bff: { [AANVRAAG]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/De aanvraag kon niet worden opgehaald/),
    },
  ],
};
