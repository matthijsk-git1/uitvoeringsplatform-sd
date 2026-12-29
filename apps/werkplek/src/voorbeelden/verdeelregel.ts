import { type Verdeeloverzicht, verdeeloverzichtSchema } from '../bff/verdeelregel';

// Voorbeelden van hoe een team verdeelt, zoals de beheerder het ziet (`GET /api/beheer/inrichting/verdeelregel/:team`; R-076, ADR-0052). Alleen
// synthetische namen.

export const schema = verdeeloverzichtSchema;

const BRAM = { id: '1a2b3c4d-0000-4000-8000-000000000021', naam: 'Bram Synthetisch' };
const LIES = { id: '1a2b3c4d-0000-4000-8000-000000000022', naam: null };

/** Een team dat niet automatisch verdeelt, met een wijziging die nog ingaat en een die is ingetrokken. */
export const verdelingNoord: Verdeeloverzicht = {
  team: { id: 'noord', naam: 'Team Noord' },
  nu: 'geen',
  gepland: [{ ingangsdag: '2027-01-01', soort: 'caseload' }],
  versie: 5,
  wijzigingen: [
    {
      tijdstip: '2026-11-13T14:20:00Z',
      door: BRAM,
      soort: 'vastgelegd',
      verdeling: 'caseload',
      ingangsdag: '2027-01-01',
    },
    { tijdstip: '2026-11-13T14:15:00Z', door: BRAM, soort: 'ingetrokken', verdeling: 'geen', ingangsdag: '2026-12-01' },
    {
      tijdstip: '2026-11-12T13:30:00Z',
      door: LIES,
      soort: 'vastgelegd',
      verdeling: 'caseload',
      ingangsdag: '2026-12-01',
    },
    { tijdstip: '2026-11-10T08:30:00Z', door: null, soort: 'vastgelegd', verdeling: 'geen', ingangsdag: '2026-11-10' },
    { tijdstip: null, door: null, soort: 'beginstand', verdeling: 'wijk', ingangsdag: null },
  ],
  meer: false,
};

/** Een team op wijk, zoals de leverancier dat inrichtte. */
export const verdelingOpWijk: Verdeeloverzicht = {
  team: { id: 'zuid', naam: 'Team Zuid' },
  nu: 'wijk',
  gepland: [],
  versie: 1,
  wijzigingen: [{ tijdstip: null, door: null, soort: 'beginstand', verdeling: 'wijk', ingangsdag: null }],
  meer: false,
};

/** Een team waar nog nooit iets voor is vastgelegd. */
export const verdelingNogNiets: Verdeeloverzicht = {
  team: { id: 'oost', naam: 'Team Oost' },
  nu: 'geen',
  gepland: [],
  versie: 0,
  wijzigingen: [],
  meer: false,
};
