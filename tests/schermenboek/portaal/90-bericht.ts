import { ok, type Scherm } from '../scherm.ts';
import { bericht, inwoner } from './voorbeelden.ts';

// Eén bericht: de ontvangstbevestiging van een melding (R-021).
export const scherm: Scherm = {
  titel: 'Bericht',
  wie: inwoner,
  toestanden: [
    {
      naam: 'ontvangstbevestiging',
      beschrijving: 'De ontvangstbevestiging als bericht',
      adres: `/berichten/${bericht.id}`,
      bff: { [`GET /api/portaal/berichten/${bericht.id}`]: ok(bericht) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Uw melding is ontvangen' }),
    },
  ],
};
