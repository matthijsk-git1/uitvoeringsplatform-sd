import type { Scherm } from '../scherm.ts';

// Het startscherm van het portaal, zonder sessie: kies uw gemeente (ADR-0026). Na het inloggen geeft de BFF in
// `?inloggen=` mee wat er misging; een inlog die geen inwoner is, weigert de BFF (ADR-0026). De gemeenten geeft de
// nagebootste BFF standaard.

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
    {
      naam: 'op-een-adres',
      beschrijving: 'Zonder sessie een andere pagina dan een bericht geopend: eerst inloggen',
      adres: '/meldingen/M-1',
      klaar: (pagina) => pagina.getByRole('link', { name: 'Inloggen bij Heuvelstad' }),
    },
    {
      naam: 'inloggen-mislukt',
      beschrijving: 'Terug na een inlog die niet lukte',
      adres: '/?inloggen=mislukt',
      klaar: (pagina) => pagina.getByRole('status').getByText('Inloggen is niet gelukt. Probeer het opnieuw.'),
    },
    {
      naam: 'inloggen-geweigerd',
      beschrijving: 'Terug na een inlog met een account dat geen inwoner is',
      adres: '/?inloggen=geweigerd',
      klaar: (pagina) => pagina.getByRole('status').getByText(/Het portaal is voor inwoners/),
    },
    {
      naam: 'gemeenten-fout',
      beschrijving: 'De gemeenten konden niet worden opgehaald',
      adres: '/',
      bff: { 'GET /auth/gemeenten': { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText('De gemeenten konden niet worden opgehaald.'),
    },
    {
      naam: 'niet-bereikbaar',
      beschrijving: 'Het portaal is niet bereikbaar: de BFF weet niet of er een sessie is',
      adres: '/',
      bff: { 'GET /auth/ik': { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Het portaal is nu niet bereikbaar/),
    },
  ],
};
