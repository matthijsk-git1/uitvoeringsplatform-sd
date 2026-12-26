import { type Jeugdwerkvoorraad, jeugdwerkvoorraadSchema } from '../bff/jeugd';

// Voorbeelden van de werkvoorraad van een jeugdconsulent (`GET /api/jeugd/werkvoorraad`, R-041 van jeugd). Alleen
// synthetisch, met vaste datums; de uitleg is die van R-038. De componenttests en het schermenboek lezen dezelfde
// voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke andere export hier is een voorbeeld.

export const schema = jeugdwerkvoorraadSchema;

/** Drie aanvragen: één in behandeling, één nog op te pakken, en één waarvan de beslisdatum niet te berekenen is. */
export const jeugdwerkvoorraad: Jeugdwerkvoorraad = [
  {
    id: 'JA-2',
    zaaknummer: '2026-000042',
    datumVanOntvangst: '2027-02-01',
    voorziening: 'ambulante jeugdhulp',
    beslissing: {
      einddatum: '2027-03-29',
      uitleg:
        'De gemeente beslist uiterlijk op 29 maart 2027: acht weken na de aanvraag van 1 februari 2027 (Algemene wet bestuursrecht, art. 4:13).',
    },
    stand: 'in behandeling',
    besluit: 'geen concept',
    taken: ['andere ouder'],
  },
  {
    id: 'JA-1',
    zaaknummer: '2026-000041',
    datumVanOntvangst: '2027-02-08',
    voorziening: 'ambulante jeugdhulp',
    beslissing: {
      einddatum: '2027-04-05',
      uitleg:
        'De gemeente beslist uiterlijk op 5 april 2027: acht weken na de aanvraag van 8 februari 2027 (Algemene wet bestuursrecht, art. 4:13).',
    },
    stand: 'toegewezen',
    besluit: 'geen concept',
    taken: [],
  },
  {
    id: 'JA-9',
    zaaknummer: '2026-000049',
    datumVanOntvangst: '2028-12-20',
    voorziening: 'ambulante jeugdhulp',
    beslissing: {
      einddatum: null,
      uitleg: 'De uiterste datum van het besluit is voor deze aanvraag niet te berekenen.',
    },
    stand: 'toegewezen',
    besluit: 'geen concept',
    taken: [],
  },
];

/** Eén aanvraag waarover al is besloten, met de twee taken die de consulent zelf afsluit. */
export const jeugdwerkvoorraadMetBesluit: Jeugdwerkvoorraad = jeugdwerkvoorraad.slice(0, 1).map((a) => ({
  ...a,
  besluit: 'bekendgemaakt',
  taken: ['bevoegdheid veranderd', 'bekendmaking aan de andere ouder'],
}));

export const legeJeugdwerkvoorraad: Jeugdwerkvoorraad = [];
