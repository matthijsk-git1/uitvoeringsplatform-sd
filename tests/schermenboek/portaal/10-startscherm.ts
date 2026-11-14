import type { Scherm } from '../scherm.ts';

// Het startscherm van het portaal, zonder sessie: kies uw gemeente (ADR-0026).
export const scherm: Scherm = {
  titel: 'Startscherm',
  wie: 'anoniem',
  toestanden: [
    {
      naam: 'uitgelogd',
      beschrijving: 'Uitgelogd: kies uw gemeente',
      adres: '/',
      klaar: (pagina) => pagina.getByRole('link', { name: 'Inloggen bij Heuvelstad' }),
    },
  ],
};
