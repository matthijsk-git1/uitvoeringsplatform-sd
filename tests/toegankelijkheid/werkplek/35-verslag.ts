import { uniekId } from '../../drivers/context.ts';
import { PEILDATUM, type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// Het verslag van het onderzoek (W4) in de toestanden die de testgegevens kunnen klaarzetten: nog geen verslag,
// een weigering van de API (niet van toepassing zonder reden, 422), na het opslaan, en delen met de inwoner: de vraag,
// geweigerd met lege onderwerpen (de fout aan elk leeg veld) en geweigerd zonder instemming. Een eigen melding per run,
// dus geen verslag van een andere test (LES-0011). Die melding heeft geen cliënt, dus delen wordt nooit gedeeld: de API
// zegt "geen instemming" (`verslag-verstrekken.ts`). Gedeeld, even bezet (503) en al gedeeld toetsen de componenttests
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
    {
      naam: 'verslag delen: de vraag of je het zeker weet',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Delen met de inwoner' }).click();
        await pagina.getByRole('button', { name: 'Ja, delen' }).waitFor();
      },
    },
    {
      naam: 'verslag niet gedeeld: lege onderwerpen, met de fout aan elk leeg veld',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Ja, delen' }).click();
        await pagina
          .getByRole('alert')
          .getByText(/zijn leeg/)
          .waitFor();
      },
    },
    {
      naam: 'verslag niet gedeeld: geen instemming met berichten via het portaal',
      async zet(pagina) {
        for (const letter of ['c', 'd', 'e', 'f', 'g']) {
          await pagina
            .getByRole('textbox', { name: `Inhoud onderwerp ${letter}` })
            .fill(`Synthetisch: de uitkomst voor onderwerp ${letter}.`);
        }
        await pagina.getByRole('button', { name: 'Opslaan' }).click();
        await pagina.getByRole('status').getByText('Het concept is opgeslagen.').waitFor();
        await pagina.getByRole('button', { name: 'Delen met de inwoner' }).click();
        await pagina.getByRole('button', { name: 'Ja, delen' }).click();
        await pagina
          .getByRole('alert')
          .getByText(/niet ingestemd met berichten via het portaal/)
          .waitFor();
      },
    },
  ],
};
