import { uniekId } from '../../drivers/context.ts';
import { PEILDATUM, type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// Het verslag van het onderzoek (W4) in de toestanden die de testgegevens kunnen klaarzetten: nog geen verslag,
// een weigering van de API (niet van toepassing zonder reden, 422) en na het opslaan. Een eigen melding per run,
// dus geen verslag van een andere test (LES-0011). Even bezet (503) en al gedeeld toetsen de componenttests
// (`apps/werkplek/src/VerslagScherm.test.tsx`) en het schermenboek; die schermen gebruiken dezelfde bouwstenen.

const MELDING = 'T-verslag';

const { naam: consulent, gemeente } = TESTGEBRUIKERS.consulent;

export const scherm: Scherm = {
  wie: 'consulent',
  async testgegevens(beheer) {
    await beheer.wijsMeldingToe(gemeente, MELDING, '2026-11-02', consulent);
  },
  toestanden: [
    {
      naam: 'verslag zonder inhoud, met de zeven onderwerpen',
      async zet(pagina) {
        await pagina.goto(url(`/meldingen/${uniekId(MELDING)}/verslag?peildatum=${PEILDATUM}`));
        await pagina.getByRole('region', { name: 'Onderwerp g' }).waitFor();
      },
    },
    {
      naam: 'verslag niet opgeslagen: niet van toepassing zonder reden',
      async zet(pagina) {
        await pagina
          .getByRole('textbox', { name: 'Inhoud onderwerp a' })
          .fill('Synthetisch: de inwoner wil weer zelf boodschappen doen.');
        await pagina.getByRole('checkbox', { name: 'Niet van toepassing onderwerp b' }).check();
        await pagina.getByRole('button', { name: 'Opslaan' }).click();
        await pagina
          .getByRole('alert')
          .getByText(/reden ontbreekt/)
          .waitFor();
      },
    },
    {
      naam: 'verslag opgeslagen, met de reden',
      async zet(pagina) {
        await pagina.getByRole('textbox', { name: 'Reden onderwerp b' }).fill('Synthetisch: niet nodig.');
        await pagina.getByRole('button', { name: 'Opslaan' }).click();
        await pagina.getByRole('status').getByText('Het concept is opgeslagen.').waitFor();
      },
    },
  ],
};
