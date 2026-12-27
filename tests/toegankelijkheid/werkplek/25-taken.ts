import { uniekId } from '../../drivers/context.ts';
import { legOverdrachtVastAlsTestgegeven } from '../../drivers/database/testgegevens-via-de-database.ts';
import { zaaknummerVan } from '../../drivers/database/zaaknummers.ts';
import { type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// Mijn taken (W7) van de consulent. Het verslag (`./35-verslag.ts`) zet een gedeeld verslag met een open
// correctieverzoek klaar bij een melding van de consulent, en de testgegevens van alle schermen staan er voordat de
// browser start. Dit scherm komt vóór het verslag, dat het verzoek daarna afhandelt; zo staat er altijd ten minste één
// open taak in de lijst, ook op een verse database. Met de link in de kop: die moet er voor de consulent zijn.
// Een overdracht afhandelen (R-010, besluit 6): een eigen melding per run met een open taak `overdracht` als
// testgegeven. De check handelt haar af met de knop in haar regel; daarna is ze dicht en blijft er niets open van deze
// run (LES-0011). De consulent heeft ook taken uit eerdere runs en scenario's, dus de check zoekt de knop van deze
// melding en rekent niet op "de enige".

const MET_OVERDRACHT = 'T-taak-overdracht';

const { naam: consulent, gemeente } = TESTGEBRUIKERS.consulent;

/** De knop in de regel van de overdracht van deze run; het tijdstip in de naam laat de check vrij. */
const afhandelen = (nummer: string) => new RegExp(`^Overdracht van melding ${nummer} van .+ afhandelen$`);

/** Hoe het scherm deze melding noemt (R-051). */
const zaaknummer = () => zaaknummerVan(gemeente, uniekId(MET_OVERDRACHT));

export const scherm: Scherm = {
  wie: 'consulent',
  async testgegevens(beheer) {
    await beheer.wijsMeldingToe(gemeente, MET_OVERDRACHT, '2026-11-02', consulent);
    await legOverdrachtVastAlsTestgegeven(gemeente, uniekId(MET_OVERDRACHT));
  },
  toestanden: [
    {
      naam: 'mijn taken, met een overdracht en de knop Afhandelen',
      async zet(pagina) {
        await pagina.goto(url('/'));
        await pagina.getByRole('navigation', { name: 'Werkplek' }).getByRole('link', { name: 'Mijn taken' }).click();
        await pagina.waitForURL(url('/taken'));
        await pagina
          .getByRole('table', { name: /^Mijn taken/ })
          .getByRole('button', { name: afhandelen(await zaaknummer()) })
          .waitFor();
      },
    },
    {
      naam: 'mijn taken, de overdracht afgehandeld',
      async zet(pagina) {
        const nummer = await zaaknummer();
        await pagina.getByRole('button', { name: afhandelen(nummer) }).click();
        await pagina.getByRole('status').getByText(`De overdracht van melding ${nummer} is afgehandeld.`).waitFor();
        await pagina.getByRole('button', { name: afhandelen(nummer) }).waitFor({ state: 'detached' });
      },
    },
  ],
};
