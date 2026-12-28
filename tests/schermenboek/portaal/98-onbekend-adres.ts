import { inwoner } from '../../../apps/portaal/src/voorbeelden/ik.ts';
import type { Scherm } from '../scherm.ts';

// Een adres dat niet bij een scherm van het portaal past, of een beschadigde link (AUD-094). Geen verzoek naar de API.
export const scherm: Scherm = {
  titel: 'Onbekend adres',
  wie: inwoner,
  toestanden: [
    {
      naam: 'pagina-niet-gevonden',
      beschrijving: 'Pagina niet gevonden, met een weg terug',
      adres: '/bestaat/niet',
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Pagina niet gevonden' }),
    },
  ],
};
