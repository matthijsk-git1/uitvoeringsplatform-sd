import { type Ondertekeningsoverzicht, ondertekeningsoverzichtSchema } from '../bff/ondertekening';

// Voorbeelden van wie een besluit ondertekent, zoals de beheerder het ziet (`GET /api/beheer/inrichting/ondertekening/:domein`; R-074, ADR-0052).
// Alleen synthetische namen en besluiten.

export const schema = ondertekeningsoverzichtSchema;

const BRAM = { id: '1a2b3c4d-0000-4000-8000-000000000021', naam: 'Bram Synthetisch' };
const LIES = { id: '1a2b3c4d-0000-4000-8000-000000000022', naam: null };

const VAN_2026 = { functie: 'teammanager Wmo', mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)' };
const VAN_2027 = { functie: 'afdelingshoofd Wmo', mandaatbesluit: 'Mandaatbesluit Vlietdorp 2027 (synthetisch)' };

/** De Wmo, met een wijziging die nog ingaat, een die is ingetrokken, en twee aangeboden besluiten die wachten. */
export const ondertekeningWmo: Ondertekeningsoverzicht = {
  domein: 'wmo',
  nu: VAN_2026,
  gepland: [{ ingangsdag: '2027-01-01', ...VAN_2027 }],
  aangeboden: 2,
  wijzigingen: [
    { tijdstip: '2026-11-13T14:20:00Z', door: BRAM, soort: 'vastgelegd', ingangsdag: '2027-01-01', ...VAN_2027 },
    {
      tijdstip: '2026-11-13T14:15:00Z',
      door: BRAM,
      soort: 'ingetrokken',
      ingangsdag: '2026-12-01',
      functie: null,
      mandaatbesluit: null,
    },
    {
      tijdstip: '2026-11-12T13:30:00Z',
      door: LIES,
      soort: 'vastgelegd',
      ingangsdag: '2026-12-01',
      functie: 'teamleider Wmo',
      mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
    },
    { tijdstip: '2026-11-10T08:30:00Z', door: null, soort: 'vastgelegd', ingangsdag: '2026-11-10', ...VAN_2026 },
    {
      tijdstip: null,
      door: null,
      soort: 'beginstand',
      ingangsdag: '2026-11-02',
      functie: 'teammanager Wmo',
      mandaatbesluit: null,
    },
  ],
  meer: false,
};

/** Jeugd bij een gemeente die er nog niets voor instelde. */
export const ondertekeningNogNiets: Ondertekeningsoverzicht = {
  domein: 'jeugd',
  nu: { functie: null, mandaatbesluit: null },
  gepland: [],
  aangeboden: 0,
  wijzigingen: [],
  meer: false,
};
