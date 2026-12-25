import type { Page } from 'playwright';
import { uniekId } from '../../drivers/context.ts';
import { zaaknummerVan } from '../../drivers/database/zaaknummers.ts';
import { PEILDATUM, type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';
import { MELDING_LET_OP } from './20-werkvoorraad.ts';

/** De knop, met het zaaknummer in zijn naam (R-051). */
const oppakken = async (pagina: Page) =>
  pagina.getByRole('button', {
    name: `Oppakken melding ${await zaaknummerVan(TESTGEBRUIKERS.consulent.gemeente, uniekId(MELDING_LET_OP))}`,
  });

// Het scherm van één melding. De melding zet de werkvoorraad klaar (`./20-werkvoorraad.ts`); het ID pas
// opvragen in de toestand, als het scenario er is.
export const scherm: Scherm = {
  wie: 'consulent',
  toestanden: [
    {
      naam: 'pagina van een melding',
      async zet(pagina) {
        await pagina.goto(url(`/meldingen/${uniekId(MELDING_LET_OP)}?peildatum=${PEILDATUM}`));
        await (await oppakken(pagina)).waitFor();
      },
    },
    {
      naam: 'melding na oppakken, met bevestiging',
      async zet(pagina) {
        await (await oppakken(pagina)).click();
        await pagina.getByRole('status').getByText('is opgepakt').waitFor();
      },
    },
    {
      naam: 'melding niet gevonden',
      async zet(pagina) {
        await pagina.goto(url('/meldingen/bestaat-niet'));
        await pagina.getByRole('alert').waitFor();
      },
    },
  ],
};
