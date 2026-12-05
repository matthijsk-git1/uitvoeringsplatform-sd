import { type Scherm, url } from './scherm.ts';

// Mijn taken (W7) van de consulent. Geen eigen testgegevens: het verslag (`./35-verslag.ts`) zet een gedeeld verslag
// met een open correctieverzoek klaar bij een melding van de consulent, en de testgegevens van alle schermen staan er
// voordat de browser start. Dit scherm komt vóór het verslag, dat het verzoek daarna afhandelt; zo staat er altijd ten
// minste één open taak in de lijst, ook op een verse database. Met de link in de kop: die moet er voor de consulent zijn.
export const scherm: Scherm = {
  wie: 'consulent',
  toestanden: [
    {
      naam: 'mijn taken',
      async zet(pagina) {
        await pagina.goto(url('/'));
        await pagina.getByRole('navigation', { name: 'Werkplek' }).getByRole('link', { name: 'Mijn taken' }).click();
        await pagina.waitForURL(url('/taken'));
        await pagina.getByRole('table', { name: /^Mijn taken/ }).waitFor();
      },
    },
  ],
};
