import { type Scherm, url } from './scherm.ts';

// De signaalgrenzen (R-077, ADR-0052): Bram opent het scherm en kijkt een wijziging na. Hij bevestigt niet: een andere grens verandert de stand
// van de zaken in andere checks.

const FORMULIER = 'Onderzoek bij de Wmo wijzigen';

export const scherm: Scherm = {
  wie: 'beheerder',
  toestanden: [
    {
      naam: 'signaalgrenzen: wat er nu geldt',
      async zet(pagina) {
        await pagina.goto(url('/beheer/inrichting/signaalgrenzen'));
        await pagina.getByRole('region', { name: 'Laatste wijzigingen' }).waitFor();
        await pagina.getByText('Doel: inrichting beheren.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'signaalgrenzen: zonder dag',
      async zet(pagina) {
        const formulier = pagina.getByRole('form', { name: FORMULIER });
        await formulier.getByRole('button', { name: 'Wijziging nakijken' }).click();
        await formulier.getByText('Vul een bestaande dag in.').waitFor();
      },
    },
    {
      naam: 'signaalgrenzen: de vraag vooraf',
      async zet(pagina) {
        const formulier = pagina.getByRole('form', { name: FORMULIER });
        await formulier.getByLabel('Gaat in op').fill('2099-01-01');
        // Een van de twee verandert iets op die dag, wat er nu ook geldt.
        const ja = pagina.getByRole('button', { name: 'Ja, wijzigen' });
        for (const dagen of ['21', '14']) {
          await formulier.getByRole('combobox', { name: '“Let op” bij' }).selectOption(dagen);
          await formulier.getByRole('button', { name: 'Wijziging nakijken' }).click();
          await ja.or(pagina.getByRole('alert')).first().waitFor();
          if (await ja.isVisible()) return;
        }
        throw new Error('Geen van beide aantallen geeft de vraag vooraf');
      },
    },
  ],
};
