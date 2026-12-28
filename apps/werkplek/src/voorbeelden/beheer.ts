import { type BeheerTeams, beheerTeamsSchema } from '../bff/beheer';

// Voorbeelden van de teams en medewerkers zoals de beheerder ze ziet (`GET /api/beheer/teams` en
// `GET /api/beheer/medewerkers`; R-023, ADR-0035). Alleen synthetische namen; de ID's hebben de vorm van een account-ID
// (BH4). De componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door
// `schema`. Elke andere export hier is een voorbeeld; de medewerkers staan in `./beheer-medewerkers.ts`, met dezelfde ID's.

export const schema = beheerTeamsSchema;

const TARA = '1a2b3c4d-0000-4000-8000-000000000001';
const FATIMA = '1a2b3c4d-0000-4000-8000-000000000002';
const ZONDER_NAAM = '1a2b3c4d-0000-4000-8000-000000000004';

/** Twee teams: Noord met een teamleider en twee consulenten (één zonder naam, die ook nog nooit inlogde), en Anker nog zonder leden. */
export const beheerTeams: BeheerTeams = {
  teams: [
    { id: 'anker', naam: 'Anker', domein: 'wmo', ontvangtNieuweZaken: false, leden: [] },
    {
      id: 'noord',
      naam: 'Team Noord',
      domein: 'wmo',
      ontvangtNieuweZaken: true,
      leden: [
        { medewerker: FATIMA, naam: 'Fatima Synthetisch', rol: 'consulent', ingelogd: true },
        { medewerker: TARA, naam: 'Tara Synthetisch', rol: 'teamleider', ingelogd: true },
        { medewerker: ZONDER_NAAM, naam: null, rol: 'consulent', ingelogd: false },
      ],
    },
  ],
};

/** Een team van de Wmo en een team van Jeugd (ADR-0042), elk met de rollen van het eigen domein. */
export const teamsVanTweeDomeinen: BeheerTeams = {
  teams: [
    {
      id: 'jeugd',
      naam: 'Team Jeugd',
      domein: 'jeugd',
      ontvangtNieuweZaken: true,
      leden: [
        {
          medewerker: '1a2b3c4d-0000-4000-8000-000000000011',
          naam: 'Jasmijn Synthetisch',
          rol: 'jeugdconsulent',
          ingelogd: true,
        },
        {
          medewerker: '1a2b3c4d-0000-4000-8000-000000000012',
          naam: 'Joost Synthetisch',
          rol: 'jeugdteamleider',
          ingelogd: false,
        },
      ],
    },
    {
      id: 'noord',
      naam: 'Team Noord',
      domein: 'wmo',
      ontvangtNieuweZaken: true,
      leden: [{ medewerker: FATIMA, naam: 'Fatima Synthetisch', rol: 'consulent', ingelogd: true }],
    },
  ],
};

/** Nog geen teams. */
export const geenTeams: BeheerTeams = { teams: [] };
