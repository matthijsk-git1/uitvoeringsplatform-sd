import { type Scherm, url } from './scherm.ts';

// Wie een besluit ondertekent (R-074, ADR-0052): Bram opent het scherm van de Wmo en kijkt een wijziging na. Hij bevestigt niet: een andere
// ondertekening laat de aangeboden besluiten van andere checks vervallen.

export const scherm: Scherm = {
  wie: 'beheerder',
  toestanden: [
    {
      naam: 'ondertekening: wat er nu geldt en wat er veranderde',
      async zet(pagina) {
        await pagina.goto(url('/beheer/inrichting/ondertekening/wmo'));
        await pagina.getByRole('table', { name: 'Laatste wijzigingen' }).waitFor();
        await pagina.getByText('Doel: inrichting beheren.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'ondertekening: een leeg veld',
      async zet(pagina) {
        await pagina.getByRole('textbox', { name: 'Functie onder het besluit' }).fill('');
        await pagina.getByRole('button', { name: 'Wijziging nakijken' }).click();
        await pagina.getByText('Vul een functie in van 1 tot 200 tekens.').waitFor();
      },
    },
    {
      naam: 'ondertekening: de vraag vooraf',
      async zet(pagina) {
        await pagina.getByRole('textbox', { name: 'Functie onder het besluit' }).fill('directeur Wmo');
        await pagina.getByLabel('Gaat in op').fill('2099-01-01');
        await pagina.getByRole('button', { name: 'Wijziging nakijken' }).click();
        await pagina.getByRole('button', { name: 'Ja, wijzigen' }).waitFor();
      },
    },
  ],
};
