import { type Jeugdverzoeken, jeugdverzoekenSchema } from '../bff/jeugdverwijzing';

// Verzoeken van een aanbieder waar geen zaak van kwam (`GET /api/jeugd/verzoeken-zonder-zaak`, R-110 van jeugd): niets over het kind. Alleen
// synthetisch. Elke andere export dan `schema` is een voorbeeld.

export const schema = jeugdverzoekenSchema;

export const jeugdverzoekenZonderZaak: Jeugdverzoeken = [
  {
    ontvangenOp: '2027-03-15T08:20:00.000Z',
    aanbieder: 'Jeugdhulp De Vlinder (synthetisch)',
    referentie: 'DV-2027-81',
    reden: 'kind onbekend',
  },
  {
    ontvangenOp: '2027-03-11T13:45:00.000Z',
    aanbieder: 'Jeugdhulp Het Kompas (synthetisch)',
    referentie: 'HK-1204',
    reden: 'geen jeugdteam',
  },
];

export const geenJeugdverzoeken: Jeugdverzoeken = [];
