import { type Scherm, url } from './scherm.ts';

// Welke aanbieder welke hulp levert (R-075, ADR-0052): Bram opent het aanbod, laat velden leeg en kijkt een wijziging na. Hij bevestigt niet: een ander
// product laat de aangeboden besluiten van andere checks vervallen.

export const scherm: Scherm = {
  wie: 'beheerder',
  toestanden: [
    {
      naam: 'aanbod: wat er geldt en wat er veranderde',
      async zet(pagina) {
        await pagina.goto(url('/beheer/inrichting/aanbod'));
        await pagina.getByRole('table', { name: 'Laatste wijzigingen' }).waitFor();
        await pagina.getByText('Doel: inrichting beheren.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'aanbod: een nieuwe voorziening met lege velden',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Voorziening toevoegen' }).click();
        await pagina.getByRole('button', { name: 'Wijziging nakijken' }).click();
        await pagina.getByText('Kies een productcategorie.').waitFor();
      },
    },
    {
      naam: 'aanbod: de vraag vooraf bij een ander product',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'begeleiding wijzigen' }).click();
        await pagina.getByRole('radio', { name: 'Een andere aanbieder of een ander product' }).check();
        await pagina.getByRole('textbox', { name: 'Productcode' }).fill('VB09');
        await pagina.getByLabel('Gaat in op').fill('2099-01-01');
        await pagina.getByRole('button', { name: 'Wijziging nakijken' }).click();
        await pagina.getByRole('button', { name: 'Ja, wijzigen' }).waitFor();
      },
    },
  ],
};
