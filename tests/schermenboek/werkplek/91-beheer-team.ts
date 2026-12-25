import type { Page } from 'playwright';
import { beheerMedewerkers } from '../../../apps/werkplek/src/voorbeelden/beheer-medewerkers.ts';
import { teamAnker, teamJeugd, teamNoord } from '../../../apps/werkplek/src/voorbeelden/beheer-team.ts';
import { beheerder } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { type Antwoord, ok, type Scherm } from '../scherm.ts';

// De pagina van één team (R-023, ADR-0035; AUD-075): de leden, een lid toevoegen of het lidmaatschap beëindigen, of nieuwe zaken hier
// binnenkomen (AUD-017), de naam, en de laatste wijzigingen met wie wat wanneer deed. Het scherm toetst niets zelf: de weigering van de API
// staat in woorden bij het formulier. De voorbeelden zijn die van de componenttests (`apps/werkplek/src/BeheerTeamScherm.test.tsx`).

const NOORD = '/beheer/teams/noord';
const ANKER = '/beheer/teams/anker';
const FATIMA = '1a2b3c4d-0000-4000-8000-000000000002';

const teams = {
  [`GET /api${NOORD}`]: ok(teamNoord),
  [`GET /api${ANKER}`]: ok(teamAnker),
  'GET /api/beheer/teams/jeugd': ok(teamJeugd),
  'GET /api/beheer/medewerkers': ok(beheerMedewerkers),
};

/** Een 422 zoals de API hem geeft: de zin en de reden als vaste waarde (ADR-0028, aanvulling 2026-12-04). */
const ongeldig = (reden: string): Antwoord => ({
  status: 422,
  lichaam: { message: `Ongeldige invoer: ${reden}`, error: 'Unprocessable Entity', statusCode: 422, reden },
});

const vraagBeeindigen = (pagina: Page) =>
  pagina
    .getByRole('button', {
      name: `Lidmaatschap beëindigen van Fatima Synthetisch (${FATIMA}) als consulent in Team Noord`,
    })
    .click();

const vraagOntvangen = (pagina: Page) =>
  pagina.getByRole('button', { name: 'Laat nieuwe meldingen bij Anker binnenkomen' }).click();

async function beeindigFatima(pagina: Page) {
  await vraagBeeindigen(pagina);
  await pagina.getByRole('button', { name: 'Ja, beëindigen' }).click();
}

export const scherm: Scherm = {
  titel: 'Eén team beheren',
  wie: beheerder,
  toestanden: [
    {
      naam: 'team',
      beschrijving:
        'De leden met naam, ID en rol, waar nieuwe meldingen binnenkomen, de naam en de laatste wijzigingen',
      adres: NOORD,
      bff: teams,
      klaar: (pagina) => pagina.getByRole('table', { name: 'Laatste wijzigingen van Team Noord' }),
    },
    {
      naam: 'nog-geen-leden',
      beschrijving: 'Een team zonder leden, waar geen nieuwe meldingen meer binnenkomen',
      adres: ANKER,
      bff: teams,
      klaar: (pagina) => pagina.getByText('Dit team heeft nog geen leden.'),
    },
    {
      naam: 'jeugd-zonder-wijzigingen',
      beschrijving: 'Een team van Jeugd (ADR-0042), waar nog niets aan veranderde',
      adres: '/beheer/teams/jeugd',
      bff: teams,
      klaar: (pagina) => pagina.getByText(/niets veranderd sinds/),
    },
    {
      naam: 'nieuwe-zaken-vraag',
      beschrijving: 'De vraag voordat nieuwe meldingen bij een ander team binnenkomen (AUD-017)',
      adres: ANKER,
      bff: teams,
      handeling: vraagOntvangen,
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, wijzigen' }),
    },
    {
      naam: 'nieuwe-zaken-geweigerd',
      beschrijving: 'Een team zonder teamleider krijgt geen nieuwe meldingen: geweigerd (422), met wat er eerst moet',
      adres: ANKER,
      bff: { ...teams, 'POST /api/beheer/teams/anker/nieuwe-zaken': ongeldig('team zonder teamleider') },
      async handeling(pagina) {
        await vraagOntvangen(pagina);
        await pagina.getByRole('button', { name: 'Ja, wijzigen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/geen teamleider/),
    },
    {
      naam: 'lid-beeindigen',
      beschrijving: 'De vraag voor het beëindigen van een lidmaatschap',
      adres: NOORD,
      bff: teams,
      handeling: vraagBeeindigen,
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, beëindigen' }),
    },
    {
      naam: 'nog-werk',
      beschrijving: 'Een consulent met open meldingen in het team: beëindigen geweigerd (422, BH8)',
      adres: NOORD,
      bff: { ...teams, 'POST /api/beheer/teams/noord/leden/beeindigen': ongeldig('nog werk in dit team') },
      handeling: beeindigFatima,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/nog meldingen of aanvragen die niet zijn afgerond/),
    },
    {
      naam: 'lid-beeindigd',
      beschrijving: 'Een lidmaatschap beëindigd: de bevestiging bovenaan',
      adres: NOORD,
      bff: { ...teams, 'POST /api/beheer/teams/noord/leden/beeindigen': ok(teamNoord.team) },
      handeling: beeindigFatima,
      klaar: (pagina) =>
        pagina.getByRole('status').getByText('Fatima Synthetisch is geen consulent meer in Team Noord.'),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Een team dat er niet is: alleen de weg terug',
      adres: '/beheer/teams/weg',
      bff: { ...teams, 'GET /api/beheer/teams/weg': { status: 404 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText('Dit team bestaat niet (meer).'),
    },
  ],
};
