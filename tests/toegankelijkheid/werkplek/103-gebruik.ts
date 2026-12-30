import { type Scherm, url } from './scherm.ts';

// Het gebruik van de schermen (R-087, ADR-0054): Bram bekijkt de aantallen en opent de vraag vooraf. Hij bevestigt niet.

export const scherm: Scherm = {
  wie: 'beheerder',
  testgegevens: async (beheer) => {
    await beheer.zijnGenoegConsulenten('Vlietdorp');
    await beheer.zetGebruik('Vlietdorp', 3);
  },
  toestanden: [
    {
      naam: 'gebruik: de aantallen per rol',
      async zet(pagina) {
        await pagina.goto(url('/beheer/inrichting/gebruik'));
        await pagina.getByRole('table', { name: 'Formulieren van de consulent' }).waitFor();
        await pagina.getByText('Doel: inrichting beheren.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'gebruik: de vraag vooraf',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Tellen uitzetten' }).click();
        await pagina.getByRole('button', { name: 'Ja, uitzetten' }).waitFor();
      },
    },
  ],
};
