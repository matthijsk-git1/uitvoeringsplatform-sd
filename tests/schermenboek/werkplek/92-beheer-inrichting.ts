import { beheerder } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { deelsIngericht, ingericht, nogNiets } from '../../../apps/werkplek/src/voorbeelden/inrichting.ts';
import { ok, type Scherm } from '../scherm.ts';

// Hoe de gemeente is ingericht (R-050, ADR-0051; AUD-014): alleen om te lezen, met per onderdeel wanneer het voor het laatst veranderde. De
// voorbeelden zijn die van de componenttests (`apps/werkplek/src/BeheerInrichtingScherm.test.tsx`).

const ADRES = '/beheer/inrichting';
const INRICHTING = `GET /api${ADRES}`;

export const scherm: Scherm = {
  titel: 'De inrichting van de gemeente',
  wie: beheerder,
  toestanden: [
    {
      naam: 'ingericht',
      beschrijving: 'Elk onderdeel van de inrichting, met de datum van de laatste wijziging',
      adres: ADRES,
      bff: { [INRICHTING]: ok(ingericht) },
      klaar: (pagina) => pagina.getByRole('table', { name: 'Verdeelregels' }),
    },
    {
      naam: 'deels-ingericht',
      beschrijving: 'Een gemeente zonder mandaat voor Jeugd, producten, bewaartermijnen en verdeelregels',
      adres: ADRES,
      bff: { [INRICHTING]: ok(deelsIngericht) },
      klaar: (pagina) => pagina.getByText(/Zonder functie en mandaatbesluit/),
    },
    {
      naam: 'nog-niet-ingericht',
      beschrijving: 'Een nieuwe gemeente, waar nog bijna niets is ingesteld',
      adres: ADRES,
      bff: { [INRICHTING]: ok(nogNiets) },
      klaar: (pagina) => pagina.getByText('Er zijn nog geen producten.'),
    },
    {
      naam: 'niet-opgehaald',
      beschrijving: 'De inrichting kon niet worden opgehaald',
      adres: ADRES,
      bff: { [INRICHTING]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert'),
    },
  ],
};
