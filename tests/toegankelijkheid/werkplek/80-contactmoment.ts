import type { Page } from 'playwright';
import { ONBEKEND_BSN } from '../../drivers/bsn.ts';
import { type Scherm, url } from './scherm.ts';

// Het contactmoment (W8; R-019, R-VB2) in de toestanden die deze run kan klaarzetten zonder blijvende gevolgen voor
// andere tests (LES-0011): het lege formulier, een fout in het formulier (geen verzoek), anoniem vastgelegd (geen
// persoonsgegevens, geen auditregel, geen melding) en een BSN dat de gemeente niet kent (422, met een auditregel van
// de weigering). Dat BSN is een gereserveerd testnummer zonder persoon (B-031): het haalt de elfproef en staat niet in
// de gesimuleerde BRP, dus de gemeente kan het nooit kennen. Niet hier: vastleggen aan een inwoner die de gemeente kent en registreren als melding. Dat vraagt
// een persoon die eerder meldde, en registreren maakt een melding die de verdeelregel aan een consulent geeft, een
// toestand die andere tests raakt. Die toestanden toetsen de componenttests (`ContactmomentScherm.test.tsx`) en het
// schermenboek; ze gebruiken dezelfde bouwstenen (kaart, melding, knop) als de toestanden hier.

const BSN_ONBEKEND = ONBEKEND_BSN;

async function openLeeg(pagina: Page): Promise<void> {
  await pagina.goto(url('/contactmoment'));
  await pagina.getByRole('heading', { level: 1, name: 'Contactmoment vastleggen' }).waitFor();
}

export const scherm: Scherm = {
  wie: 'consulent',
  toestanden: [
    {
      naam: 'contactmoment: leeg formulier, met de link in de kop',
      async zet(pagina) {
        await openLeeg(pagina);
        await pagina.getByRole('banner').getByRole('link', { name: 'Contactmoment vastleggen' }).waitFor();
      },
    },
    {
      naam: 'contactmoment: zonder kanaal, een fout in het formulier',
      async zet(pagina) {
        await openLeeg(pagina);
        await pagina.getByRole('button', { name: 'Contactmoment vastleggen' }).click();
        await pagina.getByText('Kies het kanaal.').waitFor();
      },
    },
    {
      naam: 'contactmoment: anoniem vastgelegd',
      async zet(pagina) {
        await openLeeg(pagina);
        await pagina.getByRole('radio', { name: 'Balie' }).check();
        await pagina.getByRole('button', { name: 'Contactmoment vastleggen' }).click();
        await pagina.getByRole('region', { name: 'Vastgelegd' }).waitFor();
      },
    },
    {
      naam: 'contactmoment: een BSN dat de gemeente niet kent',
      async zet(pagina) {
        await openLeeg(pagina);
        await pagina.getByRole('radio', { name: 'Telefoon' }).check();
        await pagina.getByRole('textbox', { name: /BSN/ }).fill(BSN_ONBEKEND);
        await pagina.getByRole('button', { name: 'Contactmoment vastleggen' }).click();
        await pagina
          .getByRole('alert')
          .getByText(/leg het contactmoment dan vast zonder BSN/)
          .waitFor();
        if ((await pagina.getByRole('textbox', { name: /BSN/ }).inputValue()) !== '')
          throw new Error('het BSN staat na het antwoord nog in het veld');
      },
    },
  ],
};
