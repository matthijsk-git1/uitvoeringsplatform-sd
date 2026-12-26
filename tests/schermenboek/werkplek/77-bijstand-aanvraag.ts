import {
  bijstandszaak,
  bijstandszaakBuitenDeRoute,
  bijstandszaakInBehandeling,
} from '../../../apps/werkplek/src/voorbeelden/bijstandszaak.ts';
import { inkomensconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// Eén aanvraag voor bijzondere bijstand, voor de inkomensconsulent bij wie ze ligt (R-062 en R-072 van inkomen): wat de inwoner opgaf, de termijn
// en de documenten. Het rekeningnummer staat er niet. Zonder toegang hetzelfde als bij een nummer dat niet bestaat.

const ZAAK = `GET /api/inkomen/aanvragen/${bijstandszaak.id}`;
const ADRES = `/bijstand/aanvragen/${bijstandszaak.id}`;

export const scherm: Scherm = {
  titel: 'Aanvraag bijzondere bijstand',
  wie: inkomensconsulent,
  toestanden: [
    {
      naam: 'toegewezen',
      beschrijving: 'Toegewezen en nog niet opgepakt: openen pakt niet op, daarvoor is de knop',
      adres: ADRES,
      bff: { [ZAAK]: ok(bijstandszaak) },
      klaar: (pagina) => pagina.getByRole('button', { name: `Oppakken aanvraag ${bijstandszaak.zaaknummer}` }),
    },
    {
      naam: 'in-behandeling',
      beschrijving: 'Opgepakt, met het besluit van de Raad als document om op te halen',
      adres: ADRES,
      bff: { [ZAAK]: ok(bijstandszaakInBehandeling) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Besluit van de Raad voor Rechtsbijstand' }),
    },
    {
      naam: 'buiten-de-route',
      beschrijving: 'Past niet in de route: waarom, en dat het geen reden is om af te wijzen',
      adres: ADRES,
      bff: { [ZAAK]: ok(bijstandszaakBuitenDeRoute) },
      klaar: (pagina) => pagina.getByText('Deze aanvraag past niet in de route.'),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet aan jou toegewezen, of het nummer bestaat niet: dezelfde zin',
      adres: ADRES,
      bff: { [ZAAK]: { status: 404 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/niet gevonden of niet aan jou toegewezen/),
    },
    {
      naam: 'niet-opgehaald',
      beschrijving: 'De aanvraag is niet op te halen',
      adres: ADRES,
      bff: { [ZAAK]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/kon niet worden opgehaald/),
    },
  ],
};
