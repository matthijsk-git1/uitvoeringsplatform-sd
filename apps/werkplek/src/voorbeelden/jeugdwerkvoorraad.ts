import { type Jeugdwerkvoorraad, jeugdwerkvoorraadSchema } from '../bff/jeugd';

// Voorbeelden van de werkvoorraad van een jeugdconsulent (`GET /api/jeugd/werkvoorraad`, R-041 van jeugd). Alleen
// synthetisch, met vaste datums; de uitleg is die van R-038. De componenttests en het schermenboek lezen dezelfde
// voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke andere export hier is een voorbeeld.

export const schema = jeugdwerkvoorraadSchema;

/** Drie aanvragen: één in behandeling, één nog op te pakken, en één waarvan de beslisdatum niet te berekenen is. */
export const jeugdwerkvoorraad: Jeugdwerkvoorraad = [
  {
    id: 'JA-2',
    datumVanOntvangst: '2027-02-01',
    voorziening: 'ambulante jeugdhulp',
    beslissing: {
      einddatum: '2027-03-29',
      uitleg:
        'De gemeente beslist uiterlijk op 29 maart 2027: acht weken na de aanvraag van 1 februari 2027 (Algemene wet bestuursrecht, art. 4:13).',
    },
    stand: 'in behandeling',
    taken: ['andere ouder'],
  },
  {
    id: 'JA-1',
    datumVanOntvangst: '2027-02-08',
    voorziening: 'ambulante jeugdhulp',
    beslissing: {
      einddatum: '2027-04-05',
      uitleg:
        'De gemeente beslist uiterlijk op 5 april 2027: acht weken na de aanvraag van 8 februari 2027 (Algemene wet bestuursrecht, art. 4:13).',
    },
    stand: 'toegewezen',
    taken: [],
  },
  {
    id: 'JA-9',
    datumVanOntvangst: '2028-12-20',
    voorziening: 'ambulante jeugdhulp',
    beslissing: {
      einddatum: null,
      uitleg: 'De uiterste datum van het besluit is voor deze aanvraag niet te berekenen.',
    },
    stand: 'toegewezen',
    taken: [],
  },
];

export const legeJeugdwerkvoorraad: Jeugdwerkvoorraad = [];
