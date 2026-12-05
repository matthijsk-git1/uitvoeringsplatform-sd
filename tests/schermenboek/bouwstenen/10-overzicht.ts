import type { Scherm } from '../scherm.ts';

// Het overzicht van de bouwstenen uit packages/design-system/ (`overzicht/`), elk met een voorbeeld (ADR-0007). Wat
// elke bouwsteen is en wanneer je hem kiest, staat in `packages/design-system/README.md`. Geen gebruiker, geen BFF.
export const scherm: Scherm = {
  titel: 'Overzicht',
  wie: 'anoniem',
  toestanden: [
    {
      naam: 'alle',
      beschrijving: 'Alle bouwstenen, met een voorbeeld',
      adres: '/',
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, vrijgeven' }),
    },
  ],
};
