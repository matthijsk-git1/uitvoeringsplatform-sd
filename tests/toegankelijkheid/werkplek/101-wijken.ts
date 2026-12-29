import { type Scherm, url } from './scherm.ts';

// De wijken en hun team (R-082, ADR-0027): Bram opent het formulier van een wijk en kijkt een wijziging na. Hij bevestigt niet: een ander team krijgt dan de
// meldingen van andere checks.

export const scherm: Scherm = {
  wie: 'beheerder',
  // Zonder wijk is er geen lijst. Ze hoort bij geen team, dus er verandert niets aan het verdelen.
  testgegevens: (beheer) => beheer.legWijkBijTeam('Kees', null),
  toestanden: [
    {
      naam: 'wijken: welk team een wijk heeft',
      async zet(pagina) {
        await pagina.goto(url('/beheer/inrichting/wijken'));
        await pagina.getByRole('table', { name: 'Wijken' }).waitFor();
        await pagina.getByText('Doel: inrichting beheren.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'wijken: een leeg formulier',
      async zet(pagina) {
        await pagina
          .getByRole('button', { name: /^Team van .* wijzigen$/ })
          .first()
          .click();
        await pagina.getByRole('button', { name: 'Wijziging nakijken' }).click();
        await pagina.getByText('Kies een team, of kies “Geen team”.').waitFor();
      },
    },
    {
      naam: 'wijken: de vraag vooraf',
      async zet(pagina) {
        await pagina.getByRole('combobox', { name: 'Team' }).selectOption({ label: 'Geen team' });
        await pagina.getByLabel('Gaat in op').fill('2099-01-01');
        await pagina.getByRole('button', { name: 'Wijziging nakijken' }).click();
        await pagina.getByRole('button', { name: 'Ja, wijzigen' }).waitFor();
      },
    },
  ],
};
