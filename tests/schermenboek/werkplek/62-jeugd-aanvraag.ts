import { jeugdconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { jeugdzaak, jeugdzaakInBehandeling } from '../../../apps/werkplek/src/voorbeelden/jeugdzaak.ts';
import { ok, type Scherm } from '../scherm.ts';

// Eén aanvraag voor jeugdhulp, voor de jeugdconsulent bij wie ze ligt (R-041 van jeugd): de hulpvraag, het kind, de
// ouder die aanvroeg en de beslistermijn. Zonder toegang hetzelfde als bij een nummer dat niet bestaat.

const ZAAK = `GET /api/jeugd/aanvragen/${jeugdzaak.id}`;
const ADRES = `/jeugd/aanvragen/${jeugdzaak.id}`;

export const scherm: Scherm = {
  titel: 'Aanvraag jeugdhulp',
  wie: jeugdconsulent,
  toestanden: [
    {
      naam: 'toegewezen',
      beschrijving: 'Toegewezen en nog niet opgepakt: openen pakt niet op, daarvoor is de knop',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaak) },
      klaar: (pagina) => pagina.getByRole('button', { name: `Oppakken aanvraag ${jeugdzaak.id}` }),
    },
    {
      naam: 'in-behandeling',
      beschrijving: 'Opgepakt: in behandeling, zonder knop',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakInBehandeling) },
      klaar: (pagina) => pagina.getByText('in behandeling', { exact: true }),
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
