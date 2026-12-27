import { type Scherm, url } from './scherm.ts';

// De schermen van de uitkeringsadministrateur (R-069 van inkomen): de betalingen, de aansluiting, en het betalen na een herstel. Een betaling ontstaat pas na een toekenning,
// en rekenen kan vanaf 2027-01-01 op de echte klok. De check wacht daarom op de lijst of op de zin dat er niets openstaat. De gevulde lijst, de bevestigingen
// en het nagaan staan in het schermenboek en in de componenttests (`apps/werkplek/src/Bijstandbetalingen.test.tsx` en de bestanden ernaast).

export const scherm: Scherm = {
  wie: 'uitkeringsadministrateur',
  toestanden: [
    {
      naam: 'betalingen van bijzondere bijstand',
      async zet(pagina) {
        await pagina.goto(url('/'));
        await pagina.getByRole('heading', { level: 1, name: 'Betalingen bijzondere bijstand' }).waitFor();
        await pagina.getByRole('table').or(pagina.getByText('Er zijn geen open betalingen.')).waitFor();
        await pagina.getByText('Doel: bijstand betalen.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'aansluiting van bijzondere bijstand',
      async zet(pagina) {
        await pagina.goto(url('/bijstand/aansluiting'));
        await pagina.getByRole('heading', { level: 1, name: 'Aansluiting bijzondere bijstand' }).waitFor();
        await pagina.getByText('Deze maand loopt nog. De totalen veranderen dus nog.').waitFor();
      },
    },
    {
      naam: 'betalen na een herstel: het betalen loopt',
      async zet(pagina) {
        await pagina.goto(url('/bijstand/betaalstop'));
        await pagina.getByRole('heading', { level: 1, name: 'Betalen na een herstel' }).waitFor();
        await pagina.getByText('Het betalen loopt. Er is niets na te gaan.').waitFor();
      },
    },
  ],
};
