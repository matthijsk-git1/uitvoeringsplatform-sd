import { type Bijstandswerkvoorraad, bijstandswerkvoorraadSchema } from '../bff/inkomen';

// Voorbeelden van de werkvoorraad van een inkomensconsulent (`GET /api/inkomen/werkvoorraad`, R-072 van inkomen). Alleen synthetisch, met vaste
// datums; de uitleg is die van R-061. De componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door
// `schema`. Elke andere export hier is een voorbeeld.

export const schema = bijstandswerkvoorraadSchema;

/** Drie aanvragen: één in behandeling, één nog op te pakken en buiten de route, en één waarvan de termijn stilstaat. */
export const bijstandswerkvoorraad: Bijstandswerkvoorraad = [
  {
    id: 'IA-2',
    zaaknummer: '2027-000012',
    datumVanOntvangst: '2027-02-01',
    beslissing: {
      einddatum: '2027-03-29',
      uitleg:
        'De gemeente beslist uiterlijk op 29 maart 2027: acht weken na de aanvraag van 1 februari 2027 (Algemene wet bestuursrecht, art. 4:13).',
      staatStil: false,
    },
    stand: 'in behandeling',
    buitenDeRoute: [],
  },
  {
    id: 'IA-1',
    zaaknummer: '2027-000007',
    datumVanOntvangst: '2027-02-08',
    beslissing: {
      einddatum: '2027-04-05',
      uitleg:
        'De gemeente beslist uiterlijk op 5 april 2027: acht weken na de aanvraag van 8 februari 2027 (Algemene wet bestuursrecht, art. 4:13).',
      staatStil: false,
    },
    stand: 'toegewezen',
    buitenDeRoute: ['niet alleenstaand'],
  },
  {
    id: 'IA-3',
    zaaknummer: '2027-000015',
    datumVanOntvangst: '2027-02-09',
    beslissing: {
      einddatum: '2027-04-12',
      uitleg:
        'De gemeente wacht op stukken. Daarom staat de termijn om te beslissen stil vanaf 16 februari 2027. De dagen waarop de gemeente wacht, komen erbij (Algemene wet bestuursrecht, art. 4:15).',
      staatStil: true,
    },
    stand: 'in behandeling',
    buitenDeRoute: [],
  },
];

export const legeBijstandswerkvoorraad: Bijstandswerkvoorraad = [];
