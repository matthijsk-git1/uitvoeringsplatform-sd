import { consulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import type { Scherm } from '../scherm.ts';

// Een adres dat niet bij een scherm van de werkplek past: de kop, en dat de pagina niet bestaat. Geen verzoek
// naar de API.
export const scherm: Scherm = {
  titel: 'Onbekend adres',
  wie: consulent,
  toestanden: [
    {
      naam: 'pagina-niet-gevonden',
      beschrijving: 'Pagina niet gevonden, met de kop',
      adres: '/bestaat/niet',
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Pagina niet gevonden' }),
    },
  ],
};
