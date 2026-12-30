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
      voorstel: null,
      wijzigingen: [
        { tijdstip: null, door: null, soort: 'beginstand', aan: false, ingangsdag: '2026-11-10', voorstel: null },
      ],
      meer: false,
    },
    {
      controle: 'andere-vaststeller',
      aan: false,
      gepland: [{ ingangsdag: '2027-01-01', aan: true, intrekken: 'voorstel' }],
      versie: 5,
      voorstel: null,
      wijzigingen: [
        {
          tijdstip: '2026-11-13T14:20:00Z',
          door: LOTTE,
          soort: 'vastgelegd',
          aan: true,
          ingangsdag: '2027-01-01',
          voorstel: null,
        },
        {
          tijdstip: '2026-11-12T10:00:00Z',
          door: null,
          soort: 'ingetrokken',
          aan: null,
          ingangsdag: '2026-12-01',
          voorstel: null,
        },
        {
          tijdstip: '2026-11-10T08:30:00Z',
          door: null,
          soort: 'vastgelegd',
          aan: false,
          ingangsdag: '2026-11-10',
          voorstel: null,
        },
      ],
      meer: false,
    },
    { controle: 'alleen-voor-jezelf', aan: true, gepland: [], versie: 0, voorstel: null, wijzigingen: [], meer: false },
  ],
};

/** Een gemeente waar elke controle aan staat, en waar nooit iets is vastgelegd. */
export const controlesAllesAan: Controles = {
  controles: controles.controles.map((c) => ({
    ...c,
    aan: true,
    gepland: [],
    versie: 0,
    voorstel: null,
    wijzigingen: [],
  })),
};

const BRAM = { id: '1a2b3c4d-0000-4000-8000-000000000024', naam: 'Bram Synthetisch' };
const GIJS = { id: '1a2b3c4d-0000-4000-8000-000000000025', naam: 'Gijs Synthetisch' };

/** Een voorstel om de toets uit te zetten wacht nog; een ander is goedgekeurd en gaat straks in; een derde is afgewezen (R-079). */
export const controlesMetVoorstellen: Controles = {
  controles: [
    {
      controle: 'toets',
      aan: true,
      gepland: [],
      versie: 3,
      voorstel: {
        nummer: 7,
        controle: 'toets',
        soort: 'uitzetten',
        ingangsdag: '2027-01-04',
        waarom: 'De proef met de toets op elk besluit is afgelopen.',
        door: BRAM,
        tijdstip: '2026-11-13T14:20:00Z',
        status: 'open',
        afgehandeld: null,
      },
      wijzigingen: [],
      meer: false,
    },
    {
      controle: 'andere-vaststeller',
      aan: true,
      gepland: [{ ingangsdag: '2027-02-01', aan: false, intrekken: 'direct' }],
      versie: 4,
      voorstel: {
        nummer: 6,
        controle: 'andere-vaststeller',
        soort: 'uitzetten',
        ingangsdag: '2027-02-01',
        waarom: 'In de vakantie is er maar één collega.',
        door: LOTTE,
        tijdstip: '2026-11-11T10:00:00Z',
        status: 'goedgekeurd',
        afgehandeld: { tijdstip: '2026-11-12T09:00:00Z', door: GIJS, reden: null },
      },
      wijzigingen: [
        {
          tijdstip: '2026-11-12T09:00:00Z',
          door: GIJS,
          soort: 'vastgelegd',
          aan: false,
          ingangsdag: '2027-02-01',
          voorstel: { door: LOTTE, waarom: 'In de vakantie is er maar één collega.' },
        },
      ],
      meer: false,
    },
    {
      controle: 'alleen-voor-jezelf',
      aan: true,
      gepland: [],
      versie: 0,
      voorstel: {
        nummer: 5,
        controle: 'alleen-voor-jezelf',
        soort: 'uitzetten',
        ingangsdag: '2027-01-01',
        waarom: 'Inwoners melden vaak voor een familielid.',
        door: BRAM,
        tijdstip: '2026-11-09T10:00:00Z',
        status: 'afgewezen',
        afgehandeld: {
          tijdstip: '2026-11-10T09:00:00Z',
          door: GIJS,
          reden: 'Eerst afspreken hoe we nagaan wie er meldt.',
        },
      },
      wijzigingen: [],
      meer: false,
    },
  ],
};
