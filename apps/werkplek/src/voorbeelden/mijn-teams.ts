import { type MijnTeams, mijnTeamsSchema } from '../bff/mijn-teams';

// Voorbeelden van de eigen teams met hun consulenten, zoals de BFF ze geeft (`GET /api/mijn-teams`, ADR-0034). Bij
// de teams van `./teamwerkvoorraad.ts`: `noord` en `zuid`. Alleen synthetische namen. De componenttests en het
// schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke andere export hier
// is een voorbeeld.

export const schema = mijnTeamsSchema;

/**
 * Twee teams. In Noord drie consulenten, van wie één zonder naam in de tabel `medewerker` (naam null). C-22, aan wie
 * melding M-1 in de teamwerkvoorraad is toegewezen, staat in geen van beide: die heeft het team verlaten.
 */
export const mijnTeams: MijnTeams = {
  teams: [
    {
      id: 'noord',
      naam: 'Team Noord',
      consulenten: [
        { id: 'C-15', naam: 'Fatima Synthetisch' },
        { id: 'C-20', naam: 'Daan Synthetisch' },
        { id: 'C-23', naam: null },
      ],
    },
    { id: 'zuid', naam: 'Team Zuid', consulenten: [{ id: 'C-41', naam: 'Ravi Synthetisch' }] },
  ],
};

/** Teamleider van geen team: een lege lijst, zonder auditregel (T6). */
export const geenTeams: MijnTeams = { teams: [] };

/** Het team dat een nieuwe gemeente krijgt, met een naam die als één woord in een smalle kolom moet passen (AUD-096). */
export const teamsEchteLengte: MijnTeams = {
  teams: [
    { id: 'standaard', naam: 'Standaardteam', consulenten: [{ id: 'C-15', naam: 'Fatima Synthetisch' }] },
    { id: 'zuid', naam: 'Team Zuid', consulenten: [{ id: 'C-41', naam: 'Ravi Synthetisch' }] },
  ],
};
