import { type Scherm, url } from './scherm.ts';

// De controles (R-078, ADR-0052): Bram opent het scherm en kijkt na wat er gebeurt als een inwoner alleen nog voor zichzelf mag melden. Hij bevestigt
// niet: een beheerder draait dat niet zelf terug.

const FORMULIER = 'Alleen voor jezelf melden aanzetten';

export const scherm: Scherm = {
  wie: 'beheerder',
  toestanden: [
    {
      naam: 'controles: wat er nu geldt',
      async zet(pagina) {
        await pagina.goto(url('/beheer/inrichting/controles'));
        await pagina.getByRole('region', { name: 'Laatste wijzigingen' }).waitFor();
        await pagina.getByText('Doel: inrichting beheren.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'controles: zonder dag',
      async zet(pagina) {
        const formulier = pagina.getByRole('form', { name: FORMULIER });
        await formulier.getByRole('button', { name: 'Wijziging nakijken' }).click();
        await formulier.getByText('Vul een bestaande dag in.').waitFor();
      },
    },
    {
      naam: 'controles: de vraag vooraf',
      async zet(pagina) {
        const formulier = pagina.getByRole('form', { name: FORMULIER });
        await formulier.getByLabel('Gaat aan op').fill('2099-01-01');
        await formulier.getByRole('button', { name: 'Wijziging nakijken' }).click();
        await pagina.getByRole('button', { name: 'Ja, aanzetten' }).waitFor();
      },
    },
  ],
};
