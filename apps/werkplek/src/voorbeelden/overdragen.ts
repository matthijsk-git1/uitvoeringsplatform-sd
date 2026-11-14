import { type Overgedragen, overgedragenSchema } from '../bff/overdragen';

// Voorbeelden van het antwoord op overdragen (`POST /api/teams/:team/overdragen`, R-010): het team, de nieuwe
// consulent en de overgedragen meldingen, alleen als ID (I1). Bij de teams en consulenten van `./mijn-teams.ts`. De
// componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = overgedragenSchema;

/** Het werk van Fatima (C-15) in Team Noord naar Daan (C-20): drie meldingen, op volgorde van ID. */
export const drieOvergedragen: Overgedragen = { team: 'noord', consulent: 'C-20', meldingen: ['M-2', 'M-5', 'M-8'] };

/** Eén melding. */
export const eenOvergedragen: Overgedragen = { team: 'noord', consulent: 'C-20', meldingen: ['M-2'] };

/** Niets: de vorige consulent had in het team niets wat niet is afgerond (C-R06). */
export const nietsOvergedragen: Overgedragen = { team: 'noord', consulent: 'C-20', meldingen: [] };
