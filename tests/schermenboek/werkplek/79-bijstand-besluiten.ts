import {
  bijstandsbesluiten,
  geenBijstandsbesluiten,
  metLaterBesluit,
} from '../../../apps/werkplek/src/voorbeelden/bijstandsbesluiten.ts';
import { inkomensbesluitvormer } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// De besluiten over bijzondere bijstand die op vaststellen wachten (R-068 van inkomen, ADR-0047): het startscherm van de besluitvormer van Inkomen, die voor
// de hele gemeente werkt. De voorbeelden zijn die van de componenttests (`apps/werkplek/src/Bijstandbesluiten.test.tsx`).

const LIJST = 'GET /api/inkomen/besluiten';
const ADRES = '/bijstand/besluiten';

export const scherm: Scherm = {
  titel: 'Besluiten bijzondere bijstand',
  wie: inkomensbesluitvormer,
  toestanden: [
    {
      naam: 'gevuld',
      beschrijving: 'Wat op vaststellen wacht, met de uiterste datum van het besluit; geen naam en geen bedrag',
      adres: ADRES,
      bff: { [LIJST]: ok(bijstandsbesluiten) },
      klaar: (pagina) => pagina.getByRole('table'),
    },
    {
      naam: 'terugvorderen',
      beschrijving: 'Ook een besluit over terugvorderen, zonder beslistermijn; dat staat onderaan',
      adres: ADRES,
      bff: { [LIJST]: ok(metLaterBesluit) },
      klaar: (pagina) => pagina.getByText('geen termijn, gaat over terugvorderen'),
    },
    {
      naam: 'leeg',
      beschrijving: 'Er wacht niets',
      adres: ADRES,
      bff: { [LIJST]: ok(geenBijstandsbesluiten) },
      klaar: (pagina) => pagina.getByText('Er wacht geen besluit op vaststellen.'),
    },
  ],
};
