import { type MijnWmoTeams, mijnTeamsSchema } from '../bff/mijn-teams';

// Voorbeelden van de eigen teams met hun consulenten, zoals de BFF ze geeft (`GET /api/mijn-teams`, ADR-0034). Bij
// de teams van `./teamwerkvoorraad.ts`: `noord` en `zuid`. Alleen synthetische namen. De componenttests en het
// schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke andere export hier
// is een voorbeeld.

export const schema = mijnTeamsSchema;

/**
 * Twee teams. In Noord drie consulenten, van wie één zonder naam in de tabel `medewerker` (naam null). C-22, aan wie
 * melding M-1 in de teamwerkvoorraad is toegewezen, staat in geen van beide: die heeft het team verlaten. Een melding kan ook
 * naar Team Oost, waar een ander teamleider van is.
 */
export const mijnTeams: MijnWmoTeams = {
  teams: [
    {
      id: 'noord',
      naam: 'Team Noord',
      verdeling: 'caseload',
      consulenten: [
        { id: 'C-15', naam: 'Fatima Synthetisch' },
        { id: 'C-20', naam: 'Daan Synthetisch' },
        { id: 'C-23', naam: null },
      ],
      andereTeams: [
        { id: 'oost', naam: 'Team Oost' },
        { id: 'zuid', naam: 'Team Zuid' },
      ],
    },
    {
      id: 'zuid',
      naam: 'Team Zuid',
      verdeling: 'geen',
      consulenten: [{ id: 'C-41', naam: 'Ravi Synthetisch' }],
      andereTeams: [
        { id: 'noord', naam: 'Team Noord' },
        { id: 'oost', naam: 'Team Oost' },
      ],
    },
  ],
};

/** Een gemeente met één team: een melding kan nergens anders heen. */
export const eenTeam: MijnWmoTeams = {
  teams: [
    {
      id: 'noord',
      naam: 'Team Noord',
      verdeling: 'caseload',
      consulenten: [{ id: 'C-15', naam: 'Fatima Synthetisch' }],
      andereTeams: [],
    },
  ],
};

/** Teamleider van geen team: een lege lijst, zonder auditregel (T6). */
export const geenTeams: MijnWmoTeams = { teams: [] };

/** Het team dat een nieuwe gemeente krijgt, met een naam die als één woord in een smalle kolom moet passen (AUD-096). */
export const teamsEchteLengte: MijnWmoTeams = {
  teams: [
    {
      id: 'standaard',
      naam: 'Standaardteam',
      verdeling: 'geen',
      consulenten: [{ id: 'C-15', naam: 'Fatima Synthetisch' }],
      andereTeams: [],
    },
    {
      id: 'zuid',
      naam: 'Team Zuid',
      verdeling: 'geen',
      consulenten: [{ id: 'C-41', naam: 'Ravi Synthetisch' }],
      andereTeams: [],
    },
  ],
};
