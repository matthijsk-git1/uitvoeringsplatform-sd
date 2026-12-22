import { jeugdconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import {
  aangebodenJeugdbesluit,
  bekendgemaaktJeugdbesluit,
  conceptJeugdbesluit,
  leegJeugdbesluit,
} from '../../../apps/werkplek/src/voorbeelden/jeugdbesluit.ts';
import { ok, type Scherm } from '../scherm.ts';

// Het besluit op een aanvraag voor jeugdhulp voorbereiden (R-043 van jeugd): de jeugdconsulent slaat een concept op en biedt het
// aan. Wat ontbreekt en wat in de weg staat, zegt de API.

const ADRES = '/jeugd/aanvragen/JA-1/besluit';
const BESLUIT = 'GET /api/jeugd/aanvragen/JA-1/besluit';
const OPSLAAN = 'PUT /api/jeugd/aanvragen/JA-1/besluit';
const AANBIEDEN = 'POST /api/jeugd/aanvragen/JA-1/besluit/aanbieden';
const geweigerd = (status: number, reden: string, extra: object = {}) => ({
  status,
  lichaam: { message: reden, statusCode: status, reden, ...extra },
});

export const scherm: Scherm = {
  titel: 'Besluit voorbereiden (jeugd)',
  wie: jeugdconsulent,
  toestanden: [
    {
      naam: 'leeg',
      beschrijving: 'Nog niets opgeslagen: wat er nog moet, ook in de beoordeling en bij de woonplaats',
      adres: ADRES,
      bff: { [BESLUIT]: ok(leegJeugdbesluit) },
      klaar: (pagina) => pagina.getByText(/^Nog niet ingevuld:/),
    },
    {
      naam: 'concept',
      beschrijving: 'Alles ingevuld en opgeslagen: aanbieden kan',
      adres: ADRES,
      bff: { [BESLUIT]: ok(conceptJeugdbesluit) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Aanbieden om vast te stellen' }),
    },
    {
      naam: 'fout-bij-veld',
      beschrijving: 'De einddatum ligt voor de ingangsdatum: de API weigert (422) en dat staat bij het veld',
      adres: ADRES,
      bff: { [BESLUIT]: ok(conceptJeugdbesluit), [OPSLAAN]: geweigerd(422, 'einddatum voor de ingangsdatum') },
      async handeling(pagina) {
        await pagina.getByLabel('Einddatum').fill('2027-01-01');
        await pagina.getByRole('button', { name: 'Concept opslaan' }).click();
      },
      klaar: (pagina) => pagina.getByText('De einddatum ligt voor de ingangsdatum.'),
    },
    {
      naam: 'geen-bericht-mogelijk',
      beschrijving:
        'Aanbieden geweigerd (422): zonder contactgegeven van de ouder is er geen bericht voor de aanbieder',
      adres: ADRES,
      bff: {
        [BESLUIT]: ok(conceptJeugdbesluit),
        [AANBIEDEN]: geweigerd(422, 'onvolledig', { ontbreekt: ['contactgegeven van de ouder'] }),
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Aanbieden om vast te stellen' }).click(),
      klaar: (pagina) => pagina.getByText(/^Het besluit is niet aangeboden\. De ouder deelt/),
    },
    {
      naam: 'aangeboden',
      beschrijving: 'Aangeboden: een ander stelt het vast',
      adres: ADRES,
      bff: { [BESLUIT]: ok(conceptJeugdbesluit), [AANBIEDEN]: ok(aangebodenJeugdbesluit) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Aanbieden om vast te stellen' }).click(),
      klaar: (pagina) => pagina.getByRole('status').getByText(/^Het besluit is aangeboden/),
    },
    {
      naam: 'niet-aangeboden',
      beschrijving: 'Aanbieden geweigerd: het kind heeft zijn woonplaats in een andere gemeente',
      adres: ADRES,
      bff: {
        [BESLUIT]: ok(conceptJeugdbesluit),
        [AANBIEDEN]: geweigerd(422, 'woonplaats in een andere gemeente'),
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Aanbieden om vast te stellen' }).click(),
      klaar: (pagina) => pagina.getByText(/^Het besluit is niet aangeboden\./),
    },
    {
      naam: 'veranderd',
      beschrijving: 'Intussen in een ander scherm opgeslagen (409): wat hier is geschreven blijft staan',
      adres: ADRES,
      bff: { [BESLUIT]: ok(conceptJeugdbesluit), [OPSLAAN]: geweigerd(409, 'concept veranderd') },
      async handeling(pagina) {
        await pagina.getByLabel('Motivering').fill('Een andere motivering. (synthetisch)');
        await pagina.getByRole('button', { name: 'Concept opslaan' }).click();
      },
      klaar: (pagina) => pagina.getByText(/^Het concept is niet opgeslagen\./),
    },
    {
      naam: 'bekendgemaakt',
      beschrijving: 'Het besluit zoals de ouder het kreeg, om te lezen',
      adres: ADRES,
      bff: { [BESLUIT]: ok(bekendgemaaktJeugdbesluit) },
      klaar: (pagina) => pagina.getByText(/^Op uw aanvraag van/),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet aan jou toegewezen, of het nummer bestaat niet: dezelfde zin',
      adres: ADRES,
      bff: { [BESLUIT]: { status: 404 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/niet gevonden of niet aan jou toegewezen/),
    },
  ],
};
