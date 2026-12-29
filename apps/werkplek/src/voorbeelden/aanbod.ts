import { type Aanbod, aanbodSchema, type Aanbodregel } from '../bff/aanbod';

// Voorbeelden van het aanbod zoals de beheerder dat ziet (`GET /api/beheer/inrichting/aanbod`; R-075, ADR-0052). Alleen synthetische namen en codes.

export const schema = aanbodSchema;

const BRAM = { id: '1a2b3c4d-0000-4000-8000-000000000021', naam: 'Bram Synthetisch' };
const LIES = { id: '1a2b3c4d-0000-4000-8000-000000000022', naam: null };

const VLIETDORP = 'aanbieder-vlietdorp';
const DUIN = 'aanbieder-duin';

const LEEG: Omit<Aanbodregel, 'tijdstip' | 'door' | 'soort' | 'onderdeel'> = {
  voorziening: null,
  aanbieder: null,
  naam: null,
  naamOud: null,
  agbCode: null,
  categorie: null,
  code: null,
  ingangsdag: null,
  laatsteDag: null,
  laatsteDagOud: null,
};

/** Twee voorzieningen: begeleiding gaat per 1 januari naar een andere aanbieder, en iemand vroeg haar al aan. */
export const aanbodVlietdorp: Aanbod = {
  aanbieders: [
    { id: DUIN, naam: 'Zorg aan het Duin (synthetisch)', agbCode: '00000014', laatsteDag: null },
    { id: VLIETDORP, naam: 'Aanbieder Vlietdorp (synthetisch)', agbCode: '00000001', laatsteDag: '2027-06-30' },
  ],
  voorzieningen: [
    {
      id: 'begeleiding',
      naam: 'begeleiding',
      aangevraagd: true,
      nu: { aanbieder: VLIETDORP, categorie: '02', code: 'VB01', laatsteDag: null },
      gepland: [{ ingangsdag: '2027-01-01', aanbieder: DUIN, categorie: '02', code: 'VB09', laatsteDag: null }],
    },
    {
      id: 'voorziening-dagbesteding',
      naam: 'dagbesteding',
      aangevraagd: false,
      nu: { aanbieder: DUIN, categorie: '07', code: 'VD07', laatsteDag: '2026-12-31' },
      gepland: [],
    },
  ],
  jeugdproducten: [
    {
      aanbieder: VLIETDORP,
      nu: { aanbieder: VLIETDORP, categorie: '45', code: 'VJ45', laatsteDag: null },
      gepland: [],
    },
  ],
  categorieen: [
    { code: '01', naam: 'Hulp bij het huishouden' },
    { code: '02', naam: 'Begeleiding' },
    { code: '07', naam: 'Dagbesteding' },
  ],
  wijzigingen: [
    {
      ...LEEG,
      tijdstip: '2026-11-13T14:20:00Z',
      door: BRAM,
      soort: 'toegevoegd',
      onderdeel: 'product',
      voorziening: 'begeleiding',
      aanbieder: DUIN,
      categorie: '02',
      code: 'VB09',
      ingangsdag: '2027-01-01',
    },
    {
      ...LEEG,
      tijdstip: '2026-11-13T14:15:00Z',
      door: BRAM,
      soort: 'ingetrokken',
      onderdeel: 'product',
      voorziening: 'begeleiding',
      aanbieder: DUIN,
      categorie: '02',
      code: 'VB08',
      ingangsdag: '2026-12-15',
    },
    {
      ...LEEG,
      tijdstip: '2026-11-12T13:30:00Z',
      door: LIES,
      soort: 'gewijzigd',
      onderdeel: 'aanbieder',
      aanbieder: VLIETDORP,
      naam: 'Aanbieder Vlietdorp (synthetisch)',
      naamOud: 'Aanbieder Vlietdorp (synthetisch)',
      agbCode: '00000001',
      laatsteDag: '2027-06-30',
    },
    {
      ...LEEG,
      tijdstip: '2026-11-10T08:30:00Z',
      door: null,
      soort: 'toegevoegd',
      onderdeel: 'jeugdproduct',
      voorziening: 'jeugdhulp-ambulant',
      aanbieder: VLIETDORP,
      categorie: '45',
      code: 'VJ45',
    },
    {
      ...LEEG,
      tijdstip: null,
      door: null,
      soort: 'beginstand',
      onderdeel: 'voorziening',
      voorziening: 'begeleiding',
      naam: 'begeleiding',
    },
  ],
  meer: false,
};

/** Een gemeente zonder Jeugd, die nog niets instelde. */
export const aanbodNogNiets: Aanbod = {
  aanbieders: [],
  voorzieningen: [],
  jeugdproducten: null,
  categorieen: aanbodVlietdorp.categorieen,
  wijzigingen: [],
  meer: false,
};
