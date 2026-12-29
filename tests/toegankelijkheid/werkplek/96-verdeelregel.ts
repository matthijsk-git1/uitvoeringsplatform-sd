import { type Scherm, url } from './scherm.ts';

// Hoe een team nieuwe meldingen verdeelt (R-076, ADR-0052): Bram opent het scherm van het standaardteam en kijkt een wijziging na. Hij bevestigt
// niet: een andere regel verdeelt de meldingen van andere checks.

const ADRES = '/beheer/inrichting/verdeelregel/standaard';

export const scherm: Scherm = {
  wie: 'beheerder',
  toestanden: [
    {
      naam: 'verdeelregel: wat er nu geldt',
      async zet(pagina) {
        await pagina.goto(url(ADRES));
        await pagina.getByRole('region', { name: 'Laatste wijzigingen' }).waitFor();
        await pagina.getByText('Doel: inrichting beheren.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'verdeelregel: zonder dag',
      async zet(pagina) {
        await pagina.getByRole('radio', { name: /^Niet automatisch/ }).check();
        await pagina.getByRole('button', { name: 'Wijziging nakijken' }).click();
        await pagina.getByText('Vul een bestaande dag in.').waitFor();
      },
    },
    {
      naam: 'verdeelregel: de vraag vooraf',
      async zet(pagina) {
        // Een van de twee verandert iets op die dag, wat er nu ook geldt.
        await pagina.getByLabel('Gaat in op').fill('2099-01-01');
        const ja = pagina.getByRole('button', { name: 'Ja, wijzigen' });
        for (const keuze of [/^Niet automatisch/, /^Op aantal zaken/]) {
          await pagina.getByRole('radio', { name: keuze }).check();
          await pagina.getByRole('button', { name: 'Wijziging nakijken' }).click();
          await ja.or(pagina.getByRole('alert')).first().waitFor();
          if (await ja.isVisible()) return;
        }
        throw new Error('Geen van beide keuzes geeft de vraag vooraf');
      },
    },
  ],
};
