import { type Signaalgrenzen, signaalgrenzenSchema } from '../bff/signaalgrenzen';

// Voorbeelden van de signaalgrenzen, zoals de beheerder ze ziet (`GET /api/beheer/inrichting/signaalgrenzen`; R-077, ADR-0052). Alleen synthetische
// namen.

export const schema = signaalgrenzenSchema;

const BRAM = { id: '1a2b3c4d-0000-4000-8000-000000000021', naam: 'Bram Synthetisch' };
const LIES = { id: '1a2b3c4d-0000-4000-8000-000000000022', naam: null };

/** Bij het onderzoek een eigen grens en een wijziging die nog ingaat; bij Jeugd een die is ingetrokken; de andere twee zijn nooit gewijzigd. */
export const signaalgrenzen: Signaalgrenzen = {
  signaalgrenzen: [
    {
      termijn: 'wmo-onderzoek',
      nu: 21,
      gepland: [{ ingangsdag: '2027-01-01', dagen: 10 }],
      versie: 5,
      laagste: 7,
      hoogste: 28,
      wijzigingen: [
        {
          tijdstip: '2026-11-13T14:20:00Z',
          door: BRAM,
          soort: 'vastgelegd',
          dagen: 10,
          ingangsdag: '2027-01-01',
        },
        { tijdstip: '2026-11-10T08:30:00Z', door: null, soort: 'vastgelegd', dagen: 21, ingangsdag: '2026-11-10' },
      ],
      meer: false,
    },
    { termijn: 'wmo-beslissen', nu: 5, gepland: [], versie: 0, laagste: 3, hoogste: 10, wijzigingen: [], meer: false },
    {
      termijn: 'jeugd-beslissen',
      nu: 14,
      gepland: [],
      versie: 4,
      laagste: 7,
      hoogste: 28,
      wijzigingen: [
        {
          tijdstip: '2026-11-12T14:15:00Z',
          door: LIES,
          soort: 'ingetrokken',
          dagen: null,
          ingangsdag: '2026-12-01',
        },
        { tijdstip: '2026-11-12T13:30:00Z', door: LIES, soort: 'vastgelegd', dagen: 21, ingangsdag: '2026-12-01' },
      ],
      meer: false,
    },
    {
      termijn: 'inkomen-beslissen',
      nu: 14,
      gepland: [],
      versie: 0,
      laagste: 7,
      hoogste: 28,
      wijzigingen: [],
      meer: false,
    },
  ],
};

/** Een gemeente met alleen de Wmo, die nog nooit iets koos. */
export const signaalgrenzenNogNiets: Signaalgrenzen = {
  signaalgrenzen: signaalgrenzen.signaalgrenzen
    .filter(({ termijn }) => termijn.startsWith('wmo'))
    .map((grens) => ({
      ...grens,
      nu: grens.termijn === 'wmo-onderzoek' ? 14 : 5,
      gepland: [],
      versie: 0,
      wijzigingen: [],
    })),
};
