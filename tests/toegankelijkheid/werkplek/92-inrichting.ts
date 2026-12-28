import { type Scherm, url } from './scherm.ts';

// De inrichting van de gemeente (R-050; AUD-014): Bram, de testbeheerder van Vlietdorp, opent haar. Dit scherm is om te lezen, dus
// één toestand. Wat er per onderdeel kan ontbreken, staat in de componenttests en het schermenboek. Het bestand komt na 90-beheer.ts: vlak na
// het inloggen laadt `/` nog de teams, en dat schrijft een ander doel dan deze doelbalk noemt.

export const scherm: Scherm = {
  wie: 'beheerder',
  toestanden: [
    {
      naam: 'inrichting: wat de gemeente heeft afgesproken',
      async zet(pagina) {
        await pagina.goto(url('/beheer/inrichting'));
        await pagina.getByRole('table', { name: 'Ondertekening' }).waitFor();
        await pagina.getByText('Doel: inrichting beheren.', { exact: true }).waitFor();
      },
    },
  ],
};
