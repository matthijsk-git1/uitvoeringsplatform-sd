import type { Page } from 'playwright';
import type { Scherm } from '../scherm.ts';

// Het startscherm van de werkplek, zonder sessie: kies je gemeente. Na het inloggen geeft de BFF in `?inloggen=`
// mee als het niet lukte, of als het account geen medewerker is (ADR-0018, ADR-0026). De melding staat er vanaf
// de eerste weergave; de gemeenten komen daarna.
const gemeenten = (pagina: Page) => pagina.getByRole('link', { name: 'Inloggen bij Heuvelstad' });

export const scherm: Scherm = {
  titel: 'Startscherm',
  wie: 'anoniem',
  toestanden: [
    { naam: 'uitgelogd', beschrijving: 'Uitgelogd: kies je gemeente', adres: '/', klaar: gemeenten },
    {
      naam: 'op-een-adres',
      beschrijving: 'Zonder sessie een lijst geopend: eerst inloggen',
      adres: '/taken',
      klaar: gemeenten,
    },
    {
      naam: 'op-een-zaak',
      beschrijving: 'Zonder sessie het adres van een zaak geopend: na het inloggen kom je daar terug',
      adres: '/meldingen/M-1',
      klaar: gemeenten,
    },
    { naam: 'inloggen-mislukt', beschrijving: 'Na een mislukte inlog', adres: '/?inloggen=mislukt', klaar: gemeenten },
    {
      naam: 'inloggen-geweigerd',
      beschrijving: 'Na een inlog met een account dat geen medewerker is',
      adres: '/?inloggen=geweigerd',
      klaar: gemeenten,
    },
  ],
};
