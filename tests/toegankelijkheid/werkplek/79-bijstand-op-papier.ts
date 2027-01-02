import type { Page } from 'playwright';
import { TESTINWONERS } from '../../../apps/api/src/personen/adapters/testinwoners.ts';
import { ONBEKEND_BSN } from '../../drivers/bsn.ts';
import { dagInNederland } from '../../drivers/context.ts';
import {
  laatAanvragenVoorBijstandToeAlsTestgegeven,
  zetInkomensteamKlaarAlsTestgegeven,
} from '../../drivers/database/inkomenstestgegevens.ts';
import { type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// Een aanvraag voor bijzondere bijstand op papier aannemen (R-097 van inkomen), tot het punt dat er iets ontstaat (LES-0011): opzoeken, vergelijken en de
// brief overnemen. Opzoeken geeft alleen een auditregel. Aannemen doet `bijzondere-bijstand-op-papier.feature`; hoe het scherm er daarna uitziet, staat in
// het schermenboek. Ivo krijgt een eigen team per run, want zonder team van Inkomen mag het niet.

const TEAM = 'Team Axe Papier';
const { inkomensconsulent } = TESTGEBRUIKERS;

async function zoekOp(pagina: Page, bsn: string): Promise<void> {
  await pagina.getByLabel('BSN van de aanvrager').fill(bsn);
  await pagina.getByRole('button', { name: 'Opzoeken' }).click();
}
const brief = (pagina: Page) => pagina.getByRole('form', { name: 'De brief overnemen' });

export const scherm: Scherm = {
  wie: 'inkomensconsulent',
  async testgegevens() {
    await laatAanvragenVoorBijstandToeAlsTestgegeven(inkomensconsulent.gemeente);
    await zetInkomensteamKlaarAlsTestgegeven(TEAM, inkomensconsulent.gemeente, {
      [inkomensconsulent.naam]: 'inkomensconsulent',
    });
  },
  toestanden: [
    {
      naam: 'bijstand op papier: de aanvrager opzoeken',
      async zet(pagina) {
        await pagina.goto(url('/bijstand/papieren-aanvraag'));
        await pagina.getByLabel('BSN van de aanvrager').waitFor();
        await pagina.getByText('Doel: bijstandsaanvraag aannemen.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'bijstand op papier: bij dit BSN is niemand gevonden',
      async zet(pagina) {
        await zoekOp(pagina, ONBEKEND_BSN);
        await pagina.getByText(/^Bij dit BSN is niemand gevonden/).waitFor();
      },
    },
    {
      naam: 'bijstand op papier: de gegevens vergelijken met de brief',
      async zet(pagina) {
        await zoekOp(pagina, TESTINWONERS.kees.bsn);
        await pagina.getByRole('heading', { name: 'Klopt dit met de brief?' }).waitFor();
      },
    },
    {
      naam: 'bijstand op papier: de brief overnemen, zonder invoer verstuurd',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Ja, dit klopt' }).click();
        await brief(pagina).getByRole('button', { name: 'Aanvraag aannemen' }).click();
        await brief(pagina).getByText('Kies hoe de brief binnenkwam.').waitFor();
      },
    },
    {
      naam: 'bijstand op papier: alle vragen, met een fout bij elke vraag',
      async zet(pagina) {
        await brief(pagina).getByRole('radio', { name: 'Per post' }).check();
        await brief(pagina).getByLabel('Dag waarop de gemeente de brief ontving').fill(dagInNederland());
        await brief(pagina).getByRole('group', { name: 'Wie stuurde de brief?' }).waitFor();
        await brief(pagina).getByRole('button', { name: 'Aanvraag aannemen' }).click();
        await brief(pagina).getByText('Maak een keuze.').first().waitFor();
      },
    },
    {
      naam: 'bijstand op papier: een brief van het kantoor van een advocaat',
      async zet(pagina) {
        const kies = (vraag: string | RegExp, antwoord: string) =>
          brief(pagina).getByRole('group', { name: vraag }).getByRole('radio', { name: antwoord }).check();
        await kies(/^Wat was het inkomen in /, 'Dit staat in de brief');
        await kies('Hoeveel vermogen heeft de inwoner?', 'Dit staat niet in de brief');
        await kies('Noemt de brief het rekeningnummer van de inwoner?', 'Ja');
        await kies('Wie stuurde de brief?', 'Het kantoor van de advocaat');
        await brief(pagina).getByLabel('Naam van het kantoor').waitFor();
      },
    },
  ],
};
