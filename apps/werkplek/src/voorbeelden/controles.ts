import { type Controles, controlesSchema } from '../bff/controles';

// Voorbeelden van de controles, zoals de beheerder ze ziet (`GET /api/beheer/inrichting/controles`; R-078, ADR-0052). Alleen synthetische namen.

export const schema = controlesSchema;

const LOTTE = { id: '1a2b3c4d-0000-4000-8000-000000000023', naam: 'Lotte Synthetisch' };

/** De toets stond al uit toen het platform dit ging bijhouden; vaststellen door een ander gaat straks aan; melden voor een ander is nooit toegestaan. */
export const controles: Controles = {
  controles: [
    {
      controle: 'toets',
      aan: false,
      gepland: [],
      versie: 2,
      wijzigingen: [{ tijdstip: null, door: null, soort: 'beginstand', aan: false, ingangsdag: '2026-11-10' }],
      meer: false,
    },
    {
      controle: 'andere-vaststeller',
      aan: false,
      gepland: [{ ingangsdag: '2027-01-01', aan: true }],
      versie: 5,
      wijzigingen: [
        { tijdstip: '2026-11-13T14:20:00Z', door: LOTTE, soort: 'vastgelegd', aan: true, ingangsdag: '2027-01-01' },
        { tijdstip: '2026-11-12T10:00:00Z', door: null, soort: 'ingetrokken', aan: null, ingangsdag: '2026-12-01' },
        { tijdstip: '2026-11-10T08:30:00Z', door: null, soort: 'vastgelegd', aan: false, ingangsdag: '2026-11-10' },
      ],
      meer: false,
    },
    { controle: 'alleen-voor-jezelf', aan: true, gepland: [], versie: 0, wijzigingen: [], meer: false },
  ],
};

/** Een gemeente waar elke controle aan staat, en waar nooit iets is vastgelegd. */
export const controlesAllesAan: Controles = {
  controles: controles.controles.map((c) => ({ ...c, aan: true, gepland: [], versie: 0, wijzigingen: [] })),
};
