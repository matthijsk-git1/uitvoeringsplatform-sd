import { doeVoorstelAlsTestgegeven } from '../../drivers/database/testgegevens-via-de-database.ts';
import { type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// Voorstellen beoordelen (R-079, ADR-0052): Gijs, de testgoedkeurder van Vlietdorp, opent een voorstel van Bram om de toets ver in de toekomst uit te zetten.
// Gijs beoordeelt het niet; na de check trekt `ruimOp` het in (LES-0011).

const TITEL = /^Toets bij de Wmo: uitzetten/;

export const scherm: Scherm = {
  wie: 'goedkeurder',
  async testgegevens() {
    await doeVoorstelAlsTestgegeven(TESTGEBRUIKERS.beheerder.naam, 'toets', '2099-01-01');
  },
  toestanden: [
    {
      naam: 'goedkeuren: een open voorstel, als startscherm',
      async zet(pagina) {
        await pagina.goto(url('/'));
        await pagina.getByRole('region', { name: TITEL }).waitFor();
        await pagina.getByText('Doel: inrichting goedkeuren.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'goedkeuren: de vraag vooraf',
      async zet(pagina) {
        const kaart = pagina.getByRole('region', { name: TITEL });
        await kaart.getByRole('button', { name: /^Goedkeuren: / }).click();
        await pagina.getByRole('button', { name: 'Ja, goedkeuren' }).waitFor();
      },
    },
    {
      naam: 'goedkeuren: afwijzen zonder reden',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Annuleren' }).click();
        const kaart = pagina.getByRole('region', { name: TITEL });
        await kaart.getByRole('button', { name: /^Afwijzen: / }).click();
        await kaart
          .getByRole('form', { name: /^Afwijzen: / })
          .getByRole('button', { name: 'Afwijzen', exact: true })
          .click();
        await kaart.getByText('Vul een reden in.').waitFor();
      },
    },
  ],
};
