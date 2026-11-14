import { type Teamwerkvoorraad, teamwerkvoorraadSchema } from '../bff/teamwerkvoorraad';
import { nieuweRegel, regelInBehandeling, regelVandaag, regelVerstreken } from './werkvoorraadregel';

// Voorbeelden van de teamwerkvoorraad, zoals de BFF ze geeft (`GET /api/teamwerkvoorraad`): de regels van de
// werkvoorraad met het team en de toegewezen consulent als intern ID, of null. Alleen synthetisch, met vaste
// datums. De componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door
// `schema`. Elke andere export hier is een voorbeeld.

export const schema = teamwerkvoorraadSchema;

const peildatum = '2026-11-16';

/**
 * Vier meldingen van twee teams, elk met een andere termijnstatus (R-002), twee toegewezen en twee niet, in de
 * volgorde van de API: op einddatum (R-003).
 */
export const teamwerkvoorraad: Teamwerkvoorraad = {
  peildatum,
  meldingen: [
    { ...regelVerstreken, team: 'noord', toegewezenAan: 'C-15' },
    { ...regelVandaag, team: 'zuid', toegewezenAan: null },
    { ...nieuweRegel, team: 'noord', toegewezenAan: null },
    { ...regelInBehandeling, team: 'noord', toegewezenAan: 'C-22' },
  ],
};

/** Eén melding, aan niemand toegewezen. */
export const teamwerkvoorraadMetEenMelding: Teamwerkvoorraad = {
  peildatum,
  meldingen: [{ ...nieuweRegel, team: 'noord', toegewezenAan: null }],
};

/** Geen meldingen bij jouw teams, of je bent van geen team teamleider (T6). */
export const legeTeamwerkvoorraad: Teamwerkvoorraad = { peildatum, meldingen: [] };
