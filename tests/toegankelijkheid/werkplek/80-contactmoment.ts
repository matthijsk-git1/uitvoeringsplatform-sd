import type { Page } from 'playwright';
import { TESTINWONERS } from '../../../apps/api/src/personen/adapters/testinwoners.ts';
import { ONBEKEND_BSN } from '../../drivers/bsn.ts';
import { kenInwonerAlsTestgegeven } from '../../drivers/database/testgegevens-via-de-database.ts';
import { type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// Het contactmoment (W8; R-019, R-VB2) in de toestanden die deze run kan klaarzetten zonder blijvende gevolgen voor
// andere tests (LES-0011): het lege formulier, een fout in het formulier (geen verzoek), anoniem vastgelegd (geen
// persoonsgegevens, geen auditregel, geen melding) en een BSN dat de gemeente niet kent (422, met een auditregel van
// de weigering). Dat BSN is een gereserveerd testnummer zonder persoon (B-031): het haalt de elfproef en staat niet in
// de gesimuleerde BRP, dus de gemeente kan het nooit kennen.
// Vastleggen aan een inwoner die de gemeente kent en registreren als melding (GC-034): Marieke, een testinwoner van
// Vlietdorp uit de gesimuleerde BRP (ADR-0025). Dat de gemeente haar kent, zet de databasedriver klaar als testgegeven
// (`kenInwonerAlsTestgegeven`), want het hangt anders af van een eerdere melding. Registreren maakt elke run een nieuwe
// melding, die de verdeelregel van het standaardteam verdeelt (R-009), net als de melding die de toegankelijkheidscheck
// van het portaal elke run doet. Het BSN staat na het antwoord niet meer in het veld (CM10).

const BSN_ONBEKEND = ONBEKEND_BSN;
const BEKENDE_INWONER = TESTINWONERS.marieke;
const { gemeente } = TESTGEBRUIKERS.consulent;

async function openLeeg(pagina: Page): Promise<void> {
  await pagina.goto(url('/contactmoment'));
  await pagina.getByRole('heading', { level: 1, name: 'Contactmoment vastleggen' }).waitFor();
}

export const scherm: Scherm = {
  wie: 'consulent',
  async testgegevens() {
    await kenInwonerAlsTestgegeven(gemeente, BEKENDE_INWONER.bsn);
  },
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
    {
      naam: 'contactmoment: vastgelegd bij een inwoner die de gemeente kent, met de knop registreren als melding',
      async zet(pagina) {
        await openLeeg(pagina);
        await pagina.getByRole('radio', { name: 'Telefoon' }).check();
        await pagina.getByRole('textbox', { name: /BSN/ }).fill(BEKENDE_INWONER.bsn);
        await pagina.getByRole('button', { name: 'Contactmoment vastleggen' }).click();
        await pagina.getByRole('button', { name: 'Registreren als melding' }).waitFor();
        if ((await pagina.getByRole('textbox', { name: /BSN/ }).inputValue()) !== '')
          throw new Error('het BSN staat na het antwoord nog in het veld');
      },
    },
    {
      naam: 'contactmoment: geregistreerd als melding',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Registreren als melding' }).click();
        await pagina.getByRole('region', { name: 'Geregistreerd als melding' }).waitFor();
      },
    },
  ],
};
