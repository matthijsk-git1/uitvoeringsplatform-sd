import { type AfwezigInTeam, afwezigInTeamSchema } from '../bff/afwezigheid';

// Wie in Team Noord afwezig is of dat nog wordt (`GET /api/teams/:team/afwezigheid`, R-009, AUD-069): alleen het interne ID en de dagen,
// nooit een reden. Bij de teams en consulenten van `./mijn-teams.ts`. Elke andere export dan `schema` is een voorbeeld.

export const schema = afwezigInTeamSchema;

/** Fatima is er sinds gisteren niet en het is nog niet bekend tot wanneer; Daan heeft een week in januari gepland. */
export const tweeAfwezig: AfwezigInTeam = {
  team: 'noord',
  afwezigheden: [
    { id: '1', medewerker: 'C-15', van: '2026-12-07', totEnMet: null },
    { id: '2', medewerker: 'C-20', van: '2027-01-11', totEnMet: '2027-01-15' },
  ],
};

/** Er is niemand afwezig, en er staat niets gepland. */
export const niemandAfwezig: AfwezigInTeam = { team: 'noord', afwezigheden: [] };
