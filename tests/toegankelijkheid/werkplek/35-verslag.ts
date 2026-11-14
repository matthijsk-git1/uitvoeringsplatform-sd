import { GebruikHetPortaalViaDeApi } from '../../drivers/api/portaal-via-de-api.ts';
import { WerkMetHetPlatformViaDeApi } from '../../drivers/api/werk-via-de-api.ts';
import { legVast, uniekId } from '../../drivers/context.ts';
import { PEILDATUM, type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// Het verslag van het onderzoek (W4) in de toestanden die de testgegevens kunnen klaarzetten: nog geen verslag,
// een weigering van de API (niet van toepassing zonder reden, 422), na het opslaan, en delen met de inwoner: de vraag,
// geweigerd met lege onderwerpen (de fout aan elk leeg veld) en geweigerd zonder instemming. Een eigen melding per run,
// dus geen verslag van een andere test (LES-0011). Die melding heeft geen cliënt, dus delen wordt nooit gedeeld: de API
// zegt "geen instemming" (`verslag-verstrekken.ts`). Gedeeld, even bezet (503) en al gedeeld toetsen de componenttests
// (`apps/werkplek/src/VerslagScherm.test.tsx`) en het schermenboek; die schermen gebruiken dezelfde bouwstenen.
// Een correctie afhandelen (V4) vraagt een gedeeld verslag met een correctieverzoek: Sam meldt met instemming, Fatima
// vult in en deelt, Sam vraagt een correctie, via de API-drivers, met een eigen melding per run. De laatste toestand
// handelt het verzoek af (niet overgenomen), zodat er niets openstaat dat een andere test ziet. Sam heeft al ingestemd
// met berichten via het portaal (LES-0011).

const MELDING = 'T-verslag';
const INWONER = 'Sam';

const { naam: consulent, gemeente } = TESTGEBRUIKERS.consulent;

/** De melding van Sam met het gedeelde verslag en een open correctieverzoek; gezet door de testgegevens. */
let metCorrectie: string | undefined;
const verslagMetCorrectie = (): string => {
  if (metCorrectie === undefined) throw new Error('De testgegevens voor de correctie zijn niet klaargezet');
  return metCorrectie;
};

export const scherm: Scherm = {
  wie: 'consulent',
  async testgegevens(beheer) {
    await beheer.wijsMeldingToe(gemeente, MELDING, '2026-11-02', consulent);

    legVast(INWONER, gemeente);
    const inwoner = new GebruikHetPortaalViaDeApi(INWONER);
    const gemeld = await inwoner.meld(true);
    if (gemeld === 'geweigerd') throw new Error(`${INWONER} kon niet melden`);
    await beheer.wijsGemeldeMeldingToe(gemeld.melding, consulent);
    const werk = new WerkMetHetPlatformViaDeApi(consulent);
    await werk.vulVerslagIn(gemeld.melding, ['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    const verstrekt = await werk.verstrekVerslag(gemeld.melding);
    if ('geweigerd' in verstrekt) throw new Error(`Het verslag kon niet worden gedeeld: ${verstrekt.geweigerd}`);
    await inwoner.vraagCorrectie(gemeld.melding, 'Synthetisch: bij onderwerp a staat niet wat ik zei.');
    metCorrectie = gemeld.melding;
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
    {
      naam: 'zaak met een open taak correctieverzoek, van jou, met de link naar het verzoek',
      async zet(pagina) {
        await pagina.goto(url(`/meldingen/${encodeURIComponent(verslagMetCorrectie())}?peildatum=${PEILDATUM}`));
        await pagina.getByRole('region', { name: 'Taken' }).getByRole('cell', { name: 'van jou' }).first().waitFor();
      },
    },
    {
      naam: 'verslag gedeeld, met de versies en een open correctieverzoek (het anker uit de taak)',
      async zet(pagina) {
        await pagina
          .getByRole('region', { name: 'Taken' })
          .getByRole('link', { name: 'Correctieverzoek' })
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
  ],
};
