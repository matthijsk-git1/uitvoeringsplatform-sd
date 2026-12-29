import { type Scherm, url } from './scherm.ts';

// De controles (R-078 en R-079, ADR-0052): Bram opent het scherm, kijkt na wat er gebeurt als een inwoner alleen nog voor zichzelf mag melden, en wat er
// gebeurt als de toets uitgaat. Hij bevestigt geen van beide: aanzetten draait een beheerder niet alleen terug.

const FORMULIER = 'Alleen voor jezelf melden aanzetten';
/** Staat in Vlietdorp aan, en er wacht geen voorstel over. */
const VOORSTEL_TITEL = 'Vaststellen door een ander bij de Wmo';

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
    {
      naam: 'controles: een voorstel zonder dag en reden',
      async zet(pagina) {
        await pagina.getByRole('button', { name: `${VOORSTEL_TITEL}: uitzetten voorstellen` }).click();
        const formulier = pagina.getByRole('form', { name: `${VOORSTEL_TITEL} uitzetten voorstellen` });
        await formulier.getByRole('button', { name: 'Voorstel nakijken' }).click();
        await formulier.getByText('Vul een reden in.').waitFor();
      },
    },
    {
      naam: 'controles: de vraag vóór een voorstel',
      async zet(pagina) {
        const formulier = pagina.getByRole('form', { name: `${VOORSTEL_TITEL} uitzetten voorstellen` });
        await formulier.getByLabel('Gaat uit op').fill('2099-01-01');
        await formulier.getByRole('textbox', { name: 'Waarom' }).fill('De afspraak hierover verandert (synthetisch).');
        await formulier.getByRole('button', { name: 'Voorstel nakijken' }).click();
        await pagina.getByRole('button', { name: 'Ja, voorstellen' }).waitFor();
      },
    },
  ],
};
