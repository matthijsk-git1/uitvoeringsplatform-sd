import { uniekId } from '../../drivers/context.ts';
import {
  deelVerslagAlsTestgegeven,
  verwerkCorrectieAlsTestgegeven,
  vraagCorrectieAlsTestgegeven,
} from '../../drivers/database/testgegevens-via-de-database.ts';
import { PEILDATUM, type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// Het verslag van het onderzoek (W4) in de toestanden die de testgegevens kunnen klaarzetten: nog geen verslag,
// een weigering van de API (niet van toepassing zonder reden, 422), na het opslaan, en delen met de inwoner: de vraag,
// geweigerd met lege onderwerpen (de fout aan elk leeg veld) en geweigerd zonder instemming. Een eigen melding per run,
// dus geen verslag van een andere test (LES-0011). Die melding heeft geen cliënt, dus delen wordt nooit gedeeld: de API
// zegt "geen instemming" (`verslag-verstrekken.ts`). Even bezet (503) en al gedeeld toetsen de componenttests
// (`apps/werkplek/src/VerslagScherm.test.tsx`) en het schermenboek; die schermen gebruiken dezelfde bouwstenen.
// Een correctie afhandelen (V4) vraagt een gedeeld verslag met een correctieverzoek: dat zet de databasedriver klaar
// als testgegeven bij een tweede eigen melding (`vraagCorrectieAlsTestgegeven`), ook in het cluster, waar de API van
// buiten niet bereikbaar is. De cliënt heeft geen instemming met het portaal, dus verwerken zou niet lukken; de check
// toetst verwerken met "niets veranderd" en neemt het verzoek daarna niet over, zodat er niets openblijft (LES-0011).
// Een gedeeld verslag zonder verzoek, en een verslag met een verzoek dat is verwerkt in versie 2, zet de databasedriver
// ook klaar, elk bij een eigen melding (`deelVerslagAlsTestgegeven`, `verwerkCorrectieAlsTestgegeven`). Bij het tweede
// opent de check het blok met wat er in versie 2 veranderde (#273); dat haalt de verschillen bij de API op.

const MELDING = 'T-verslag';
const MET_CORRECTIE = 'T-verslag-correctie';
const GEDEELD = 'T-verslag-gedeeld';
const VERWERKT = 'T-verslag-verwerkt';

const adres = (melding: string) => url(`/meldingen/${uniekId(melding)}/verslag?peildatum=${PEILDATUM}`);

const { naam: consulent, gemeente } = TESTGEBRUIKERS.consulent;

export const scherm: Scherm = {
  wie: 'consulent',
  async testgegevens(beheer) {
    await beheer.wijsMeldingToe(gemeente, MELDING, '2026-11-02', consulent);
    await beheer.wijsMeldingToe(gemeente, MET_CORRECTIE, '2026-11-02', consulent);
    await vraagCorrectieAlsTestgegeven(
      gemeente,
      uniekId(MET_CORRECTIE),
      'Synthetisch: bij onderwerp a staat niet wat ik zei.',
    );
    await beheer.wijsMeldingToe(gemeente, GEDEELD, '2026-11-02', consulent);
    await deelVerslagAlsTestgegeven(gemeente, uniekId(GEDEELD));
    await beheer.wijsMeldingToe(gemeente, VERWERKT, '2026-11-02', consulent);
    await verwerkCorrectieAlsTestgegeven(gemeente, uniekId(VERWERKT), 'Synthetisch: ik woon niet alleen.');
  },
  toestanden: [
    {
      naam: 'verslag zonder inhoud, met de zeven onderwerpen',
      async zet(pagina) {
        await pagina.goto(adres(MELDING));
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
    {
      naam: 'zaak met een open taak correctieverzoek, van jou, met de link naar het verzoek',
      async zet(pagina) {
        await pagina.goto(url(`/meldingen/${uniekId(MET_CORRECTIE)}?peildatum=${PEILDATUM}`));
        await pagina
          .getByRole('region', { name: 'Zaakverloop' })
          .getByText('Correctieverzoek ontvangen', { exact: true })
          .waitFor();
        await pagina
          .getByRole('region', { name: 'Eerst nodig' })
          .getByText('Aandacht: correctieverzoek.')
          .first()
          .waitFor();
      },
    },
    {
      naam: 'verslag gedeeld, met de versies en een open correctieverzoek (het anker uit de taak)',
      async zet(pagina) {
        await pagina
          .getByRole('region', { name: 'Eerst nodig' })
          .getByRole('link', { name: 'Bekijk correctieverzoek' })
          .first()
          .click();
        await pagina.getByRole('button', { name: 'Verwerken in een nieuwe versie' }).waitFor();
        await pagina.getByRole('table', { name: 'Versies van het verslag' }).waitFor();
      },
    },
    {
      naam: 'correctie verwerken: de vraag of je het zeker weet',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Verwerken in een nieuwe versie' }).click();
        await pagina.getByRole('button', { name: 'Ja, verwerken' }).waitFor();
      },
    },
    {
      naam: 'correctie niet verwerkt: het verslag is niet veranderd',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Ja, verwerken' }).click();
        await pagina
          .getByRole('alert')
          .getByText(/niet veranderd sinds de laatste versie/)
          .waitFor();
      },
    },
    {
      naam: 'correctie niet overnemen: de uitleg ontbreekt, met de fout aan het veld',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Niet overnemen', exact: true }).click();
        await pagina.getByRole('button', { name: 'Niet overnemen, met deze uitleg' }).click();
        await pagina.getByText('Schrijf een uitleg voor de inwoner, van hoogstens 2.000 tekens.').waitFor();
      },
    },
    {
      naam: 'correctie niet overgenomen, met de uitleg; het verslag weer op slot',
      async zet(pagina) {
        await pagina
          .getByRole('textbox', { name: 'Uitleg aan de inwoner' })
          .fill('Synthetisch: in het gesprek ging het over de winkel om de hoek.');
        await pagina.getByRole('button', { name: 'Niet overnemen, met deze uitleg' }).click();
        await pagina
          .getByRole('status')
          .getByText(/^Het correctieverzoek is niet overgenomen/)
          .waitFor();
      },
    },
    {
      naam: 'verslag gedeeld, op slot, zonder correctieverzoek',
      async zet(pagina) {
        await pagina.goto(adres(GEDEELD));
        await pagina.getByText(/Een nieuwe versie komt er alleen met een correctieverzoek/).waitFor();
      },
    },
    {
      naam: 'verslag met een correctieverzoek verwerkt in versie 2',
      async zet(pagina) {
        await pagina.goto(adres(VERWERKT));
        await pagina.getByRole('table', { name: 'Versies van het verslag' }).waitFor();
        await pagina.getByText('verwerkt in versie 2').first().waitFor();
      },
    },
    {
      naam: 'verslag: wat veranderde in versie 2, het blok open',
      async zet(pagina) {
        await pagina.getByText(/^Wat veranderde in versie 2/).click();
        await pagina.getByRole('heading', { name: 'Onderwerp a: veranderd' }).waitFor();
      },
    },
  ],
};
