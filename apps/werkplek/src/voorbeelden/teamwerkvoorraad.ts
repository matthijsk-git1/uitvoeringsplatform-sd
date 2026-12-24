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

/** ADR-0038, optie 6A. Na bekendmaking staat er nog een taak open. */
export const metOpenTaak: Teamwerkvoorraad = {
  peildatum,
  meldingen: [
    ...teamwerkvoorraad.meldingen,
    {
      ...regelInBehandeling,
      id: 'M-10',
      team: 'zuid',
      toegewezenAan: 'C-41',
      status: 'afgerond',
      termijn: 'beslistermijn',
      einddatum: null,
      termijnstatus: null,
      resterendeDagen: null,
      uitleg: 'De melding is afgerond: er loopt geen termijn. Ze staat hier omdat er nog een taak open is.',
    },
  ],
};

/** Zestien meldingen met een nummer en een teamnaam van echte lengte: een pagina vol en een tweede (AUD-096). */
export const tweePaginasEchteLengte: Teamwerkvoorraad = {
  peildatum,
  meldingen: Array.from({ length: 16 }, (_, i) => ({
    ...nieuweRegel,
    id: `4f1c2a7e-9b3d-4c58-8e16-7a2d5f0b9c${(i + 10).toString(16).padStart(2, '0')}`,
    team: 'standaard',
    toegewezenAan: null,
  })),
};
