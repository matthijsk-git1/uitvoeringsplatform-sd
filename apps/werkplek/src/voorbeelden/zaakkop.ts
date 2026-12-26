import { type Zaakkop, zaakkopSchema } from '../bff/werkvoorraad';

// De stand en de termijn die elke `GET` onder een Wmo-zaak meegeeft voor de kop (`zaakkop`, R-052 van wmo-melding). Alleen synthetisch.
// Elke andere export dan `schema` is een voorbeeld.

export const schema = zaakkopSchema;

export const inOnderzoek: Zaakkop = {
  status: 'in behandeling',
  termijn: 'onderzoekstermijn',
  termijnstatus: 'ruim',
  resterendeDagen: 26,
};

export const onderzoekUitgevoerd: Zaakkop = {
  ...inOnderzoek,
  termijnstatus: 'onderzoek uitgevoerd',
  resterendeDagen: null,
};

export const beslistermijnLoopt: Zaakkop = {
  status: 'in behandeling',
  termijn: 'beslistermijn',
  termijnstatus: 'let op',
  resterendeDagen: 9,
};

export const zaakAfgerond: Zaakkop = {
  status: 'afgerond',
  termijn: 'beslistermijn',
  termijnstatus: null,
  resterendeDagen: null,
};
