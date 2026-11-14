import { uniekId } from '../../drivers/context.ts';
import { PEILDATUM, type Scherm, url } from './scherm.ts';
import { MELDING_LET_OP } from './20-werkvoorraad.ts';

// Het scherm van één melding. De melding zet de werkvoorraad klaar (`./20-werkvoorraad.ts`); het ID pas
// opvragen in de toestand, als het scenario er is.
export const scherm: Scherm = {
  wie: 'consulent',
  toestanden: [
    {
      naam: 'pagina van een melding',
      async zet(pagina) {
        const id = uniekId(MELDING_LET_OP);
        await pagina.goto(url(`/meldingen/${id}?peildatum=${PEILDATUM}`));
        await pagina.getByRole('button', { name: `Oppakken melding ${id}` }).waitFor();
      },
    },
    {
      naam: 'melding na oppakken, met bevestiging',
      async zet(pagina) {
        await pagina.getByRole('button', { name: `Oppakken melding ${uniekId(MELDING_LET_OP)}` }).click();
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
