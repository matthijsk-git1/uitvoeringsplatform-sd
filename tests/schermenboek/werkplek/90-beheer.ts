import type { Page } from 'playwright';
import { beheerTeams, geenTeams, teamsVanTweeDomeinen } from '../../../apps/werkplek/src/voorbeelden/beheer.ts';
import { beheerMedewerkers } from '../../../apps/werkplek/src/voorbeelden/beheer-medewerkers.ts';
import { beheerder } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { type Antwoord, ok, type Scherm } from '../scherm.ts';

// Teams en medewerkers (R-023, ADR-0035; plan-beheer-teams-en-medewerkers.md, stap 5): alleen voor de beheerder. De
// teams met hun leden, team aanmaken en hernoemen, een lid toevoegen of het lidmaatschap beëindigen, en de medewerkers
// met het ID van hun account. Het scherm toetst niets zelf: de weigering van de API in woorden bij het formulier. De voorbeelden
// zijn die van de componenttests (`apps/werkplek/src/BeheerScherm.test.tsx`).

const TEAMS = 'GET /api/beheer/teams';
const MEDEWERKERS = 'GET /api/beheer/medewerkers';
const ADRES = '/beheer';
const FATIMA = '1a2b3c4d-0000-4000-8000-000000000002';

const lijsten = { [TEAMS]: ok(beheerTeams), [MEDEWERKERS]: ok(beheerMedewerkers) };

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
  titel: 'Teams en medewerkers',
  wie: beheerder,
  toestanden: [
    {
      naam: 'lijsten',
      beschrijving: 'De teams met hun leden op naam en rol (Anker nog zonder leden), en de medewerkers met het ID',
      adres: ADRES,
      bff: lijsten,
      klaar: (pagina) => pagina.getByRole('table', { name: 'Medewerkers' }),
    },
    {
      naam: 'twee-domeinen',
      beschrijving: 'Een team van Jeugd en een team van de Wmo, elk met de rollen van het eigen domein (ADR-0042)',
      adres: ADRES,
      bff: { [TEAMS]: ok(teamsVanTweeDomeinen), [MEDEWERKERS]: ok(beheerMedewerkers) },
      klaar: (pagina) => pagina.getByRole('region', { name: 'Team Jeugd' }),
    },
    {
      naam: 'geen-teams',
      beschrijving: 'Nog geen teams: alleen team aanmaken',
      adres: ADRES,
      bff: { [TEAMS]: ok(geenTeams), [MEDEWERKERS]: ok(beheerMedewerkers) },
      klaar: (pagina) => pagina.getByText('Er zijn nog geen teams.'),
    },
    {
      naam: 'team-aangemaakt',
      beschrijving: 'Een team aangemaakt: de bevestiging bovenaan, de lijsten opnieuw opgehaald',
      adres: ADRES,
      bff: {
        ...lijsten,
        'POST /api/beheer/teams': {
          status: 201,
          lichaam: { id: 't-1', naam: 'Team Oost', domein: 'wmo', ontvangtNieuweZaken: false, leden: [] },
        },
      },
      async handeling(pagina) {
        const f = pagina.getByRole('form', { name: 'Team aanmaken' });
        await f.getByRole('textbox', { name: 'Naam van het nieuwe team' }).fill('Team Oost');
        await f.getByRole('button', { name: 'Team aanmaken' }).click();
      },
      klaar: (pagina) => pagina.getByRole('status').getByText('Team Oost is aangemaakt, nog zonder leden.'),
    },
    {
      naam: 'naam-ongeldig',
      beschrijving: 'Een team zonder naam: de API weigert (422), de reden in woorden bij het veld',
      adres: ADRES,
      bff: { ...lijsten, 'POST /api/beheer/teams': ongeldig('naam ongeldig') },
      handeling: (pagina) =>
        pagina.getByRole('form', { name: 'Team aanmaken' }).getByRole('button', { name: 'Team aanmaken' }).click(),
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Vul een naam in van 1 tot 200 tekens/),
    },
    {
      naam: 'nieuwe-zaken-vraag',
      beschrijving: 'De vraag voordat nieuwe meldingen bij een ander team binnenkomen (AUD-017)',
      adres: ADRES,
      bff: lijsten,
      handeling: vraagOntvangen,
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, wijzigen' }),
    },
    {
      naam: 'nieuwe-zaken-geweigerd',
      beschrijving: 'Een team zonder teamleider krijgt geen nieuwe meldingen: geweigerd (422), met wat er eerst moet',
      adres: ADRES,
      bff: { ...lijsten, 'POST /api/beheer/teams/anker/nieuwe-zaken': ongeldig('team zonder teamleider') },
      async handeling(pagina) {
        await vraagOntvangen(pagina);
        await pagina.getByRole('button', { name: 'Ja, wijzigen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/geen teamleider/),
    },
    {
      naam: 'lid-beeindigen',
      beschrijving: 'De vraag voor het beëindigen van een lidmaatschap',
      adres: ADRES,
      bff: lijsten,
      handeling: vraagBeeindigen,
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, beëindigen' }),
    },
    {
      naam: 'nog-werk',
      beschrijving: 'Een consulent met open meldingen in het team: beëindigen geweigerd (422, BH8)',
      adres: ADRES,
      bff: { ...lijsten, 'POST /api/beheer/teams/noord/leden/beeindigen': ongeldig('nog werk in dit team') },
      handeling: beeindigFatima,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/nog meldingen of aanvragen die niet zijn afgerond/),
    },
    {
      naam: 'lid-beeindigd',
      beschrijving: 'Een lidmaatschap beëindigd: de bevestiging bovenaan',
      adres: ADRES,
      bff: { ...lijsten, 'POST /api/beheer/teams/noord/leden/beeindigen': ok(beheerTeams.teams[1]) },
      handeling: beeindigFatima,
      klaar: (pagina) =>
        pagina.getByRole('status').getByText('Fatima Synthetisch is geen consulent meer in Team Noord.'),
    },
    {
      naam: 'id-geen-account',
      beschrijving: 'Een medewerker met een ID dat geen account-ID is: de API weigert (400), de vorm in woorden',
      adres: ADRES,
      bff: { ...lijsten, 'POST /api/beheer/medewerkers': { status: 400, lichaam: { message: 'Ongeldig verzoek' } } },
      async handeling(pagina) {
        const f = pagina.getByRole('form', { name: 'Medewerker toevoegen' });
        await f.getByRole('textbox', { name: 'ID van het account' }).fill('fatima');
        await f.getByRole('textbox', { name: 'Naam' }).fill('Fatima Synthetisch');
        await f.getByRole('button', { name: 'Medewerker toevoegen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/niet de vorm van een account-ID/),
    },
    {
      naam: 'even-bezet',
      beschrijving: 'Het team is even bezet (503): niets veranderd, met wanneer opnieuw',
      adres: ADRES,
      bff: {
        ...lijsten,
        [`PUT /api/beheer/medewerkers/${FATIMA}/naam`]: { status: 503, headers: { 'Retry-After': '2' } },
      },
      async handeling(pagina) {
        const f = pagina.getByRole('form', { name: 'Naam van een medewerker wijzigen' });
        await f.getByRole('combobox', { name: 'Medewerker' }).selectOption(FATIMA);
        await f.getByRole('textbox', { name: 'Nieuwe naam' }).fill('Fatma Synthetisch');
        await f.getByRole('button', { name: 'Naam wijzigen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/even bezet/),
    },
    {
      naam: 'niet-opgehaald',
      beschrijving: 'De lijsten zijn niet op te halen: geen formulieren',
      adres: ADRES,
      bff: { [TEAMS]: { status: 500 }, [MEDEWERKERS]: ok(beheerMedewerkers) },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/konden niet worden opgehaald/),
    },
  ],
};
