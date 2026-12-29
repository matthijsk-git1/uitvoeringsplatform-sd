import { type Wijkoverzicht, wijkenSchema } from '../bff/wijken';

// Voorbeelden van de wijken en hun team, zoals de beheerder ze ziet (`GET /api/beheer/inrichting/wijken`; R-082, ADR-0027). Alleen synthetische namen.

export const schema = wijkenSchema;

const BRAM = { id: '1a2b3c4d-0000-4000-8000-000000000021', naam: 'Bram Synthetisch' };
const NOORD = { id: 'noord', naam: 'Team Noord' };
const ZUID = { id: 'zuid', naam: 'Team Zuid' };

/** Een wijk met een team, een zonder, een met een wijziging die nog ingaat, en een die niet meer in de tabel staat. */
export const wijken: Wijkoverzicht = {
  peildatum: '2026-08-01',
  verouderd: false,
  zonderWijk: { id: 'standaard', naam: 'Standaardteam' },
  wijken: [
    { wijkcode: '0518Z1', naam: 'Centrum', vervallen: false, team: null, gepland: [], versie: 0 },
    {
      wijkcode: '0518Z2',
      naam: 'Havenkwartier',
      vervallen: false,
      team: ZUID,
      gepland: [{ ingangsdag: '2027-01-01', team: NOORD }],
      versie: 4,
    },
    { wijkcode: '0518Z3', naam: 'Noord', vervallen: false, team: NOORD, gepland: [], versie: 1 },
    { wijkcode: '0518Z9', naam: 'Oude Polder', vervallen: true, team: ZUID, gepland: [], versie: 2 },
  ],
  teams: [
    { ...NOORD, verdeling: 'caseload' },
    { ...ZUID, verdeling: 'geen' },
  ],
  wijzigingen: [
    {
      tijdstip: '2026-11-13T14:20:00Z',
      door: BRAM,
      soort: 'vastgelegd',
      wijkcode: '0518Z2',
      team: NOORD,
      ingangsdag: '2027-01-01',
    },
    {
      tijdstip: '2026-11-13T14:15:00Z',
      door: BRAM,
      soort: 'ingetrokken',
      wijkcode: '0518Z1',
      team: null,
      ingangsdag: '2026-12-01',
    },
    {
      tijdstip: '2026-11-12T13:30:00Z',
      door: { id: '1a2b3c4d-0000-4000-8000-000000000022', naam: null },
      soort: 'vastgelegd',
      wijkcode: '0518Z8',
      team: null,
      ingangsdag: '2026-11-12',
    },
    {
      tijdstip: '2026-11-10T08:30:00Z',
      door: null,
      soort: 'vastgelegd',
      wijkcode: '0518Z3',
      team: NOORD,
      ingangsdag: '2026-11-10',
    },
  ],
  meer: false,
};

/** De leverancier las de tabel nog niet in. */
export const wijkenNogNietIngelezen: Wijkoverzicht = {
  ...wijken,
  peildatum: null,
  wijken: [],
  wijzigingen: [],
};

/** Een tabel van meer dan vijftien maanden geleden. */
export const wijkenVerouderd: Wijkoverzicht = { ...wijken, peildatum: '2025-08-01', verouderd: true };
