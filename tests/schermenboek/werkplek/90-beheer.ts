import { beheerTeams, geenTeams, teamsVanTweeDomeinen } from '../../../apps/werkplek/src/voorbeelden/beheer.ts';
import { beheerMedewerkers } from '../../../apps/werkplek/src/voorbeelden/beheer-medewerkers.ts';
import { beheerder } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { type Antwoord, ok, type Scherm } from '../scherm.ts';

// Teams en medewerkers (R-023, ADR-0035; plan-beheer-teams-en-medewerkers.md, stap 5): alleen voor de beheerder. De
// teams met een zoekveld (AUD-075; de pagina van één team is een eigen scherm), team aanmaken, en de medewerkers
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

export const scherm: Scherm = {
  titel: 'Teams en medewerkers',
  wie: beheerder,
  toestanden: [
    {
      naam: 'lijsten',
      beschrijving: 'De teams met teamleider, aantal leden en of ze nieuwe zaken krijgen, en de medewerkers met het ID',
      adres: ADRES,
      bff: lijsten,
      klaar: (pagina) => pagina.getByRole('table', { name: 'Medewerkers' }),
    },
    {
      naam: 'twee-domeinen',
      beschrijving: 'Een team van Jeugd en een team van de Wmo (ADR-0042)',
      adres: ADRES,
      bff: { [TEAMS]: ok(teamsVanTweeDomeinen), [MEDEWERKERS]: ok(beheerMedewerkers) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Team Jeugd' }),
    },
    {
      naam: 'gezocht',
      beschrijving: 'Een team gezocht op de naam van een lid: hoeveel er over zijn, en alleen dat team (AUD-075)',
      adres: ADRES,
      bff: lijsten,
      handeling: (pagina) => pagina.getByRole('searchbox', { name: 'Zoek een team' }).fill('fatima'),
      klaar: (pagina) => pagina.getByText('1 van de 2 teams.'),
    },
    {
      naam: 'niets-gevonden',
      beschrijving: 'Geen team met deze tekst: dat staat er, zonder lege tabel',
      adres: ADRES,
      bff: lijsten,
      handeling: (pagina) => pagina.getByRole('searchbox', { name: 'Zoek een team' }).fill('zuid'),
      klaar: (pagina) => pagina.getByText('Geen team gevonden.'),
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
