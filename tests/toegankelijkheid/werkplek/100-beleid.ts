import { laatAanvragenVoorBijstandToeAlsTestgegeven } from '../../drivers/database/inkomenstestgegevens.ts';
import { type Scherm, url } from './scherm.ts';

// Het beleid voor bijzondere bijstand (R-080, ADR-0052): Bram opent het scherm, laat het formulier leeg, en kijkt daarna na wat nieuw beleid verandert.
// Hij doet het voorstel niet.

const NIEUW = 'Nieuw beleid voorstellen';

export const scherm: Scherm = {
  wie: 'beheerder',
  testgegevens: () => laatAanvragenVoorBijstandToeAlsTestgegeven('Vlietdorp'),
  toestanden: [
    {
      naam: 'beleid: wat er nu geldt',
      async zet(pagina) {
        await pagina.goto(url('/beheer/inrichting/beleid'));
        await pagina.getByRole('region', { name: 'Laatste wijzigingen' }).waitFor();
        await pagina.getByText('Doel: inrichting beheren.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'beleid: een onvolledig voorstel',
      async zet(pagina) {
        await pagina.getByRole('button', { name: NIEUW }).click();
        const formulier = pagina.getByRole('form', { name: NIEUW });
        await formulier.getByRole('radio', { name: 'Ja, een eigen bedrag' }).check();
        await formulier.getByRole('button', { name: 'Voorstel nakijken' }).click();
        await formulier.getByText('Vul een reden in.').waitFor();
      },
    },
    {
      naam: 'beleid: de vraag vóór een voorstel, met oud naast nieuw',
      async zet(pagina) {
        const formulier = pagina.getByRole('form', { name: NIEUW });
        await formulier.getByLabel('Gaat in op').fill('2099-01-01');
        await formulier.getByLabel('Geldt tot en met').fill('2099-12-31');
        for (const [naam, waarde] of [
          ['Vrijgesteld inkomen', '110'],
          ['Draagkracht', '25,5'],
          ['Draagkrachtperiode', '12'],
          ['Bron', 'Beleidsregels (synthetisch)'],
          ['Waarom', 'Het college stelde nieuwe regels vast (synthetisch).'],
        ] as const) {
          await formulier.getByRole('textbox', { name: naam, exact: true }).fill(waarde);
        }
        await formulier.getByRole('radio', { name: 'Nee', exact: true }).check();
        await formulier.getByRole('button', { name: 'Voorstel nakijken' }).click();
        await pagina.getByRole('button', { name: 'Ja, voorstellen' }).waitFor();
      },
    },
  ],
};
