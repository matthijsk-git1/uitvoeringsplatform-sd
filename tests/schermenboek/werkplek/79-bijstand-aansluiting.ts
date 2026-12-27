import { legeMaand, maart } from '../../../apps/werkplek/src/voorbeelden/aansluiting.ts';
import { uitkeringsadministrateur } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// De aansluiting van bijzondere bijstand met het financiële systeem (R-069 van inkomen, F4). De voorbeelden zijn die van de componenttests
// (`apps/werkplek/src/Bijstandaansluiting.test.tsx`).

const AANSLUITING = 'GET /api/inkomen/betalingen/aansluiting';
const ADRES = '/bijstand/aansluiting';

export const scherm: Scherm = {
  titel: 'Aansluiting bijzondere bijstand',
  wie: uitkeringsadministrateur,
  toestanden: [
    {
      naam: 'gevuld',
      beschrijving: 'Per dag en over de maand, waar het verschil zit, en wat er buiten het systeem is betaald',
      adres: ADRES,
      bff: { [AANSLUITING]: ok(maart) },
      klaar: (pagina) => pagina.getByRole('heading', { name: 'Buiten het systeem betaald' }),
    },
    {
      naam: 'leeg',
      beschrijving: 'Een maand waarin niets is betaald',
      adres: ADRES,
      bff: { [AANSLUITING]: ok(legeMaand) },
      klaar: (pagina) => pagina.getByText('In deze maand is er niets vrijgegeven, uitgevoerd of teruggeboekt.'),
    },
  ],
};
