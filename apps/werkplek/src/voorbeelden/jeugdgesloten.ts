import { geslotenJeugdzakenSchema, type GeslotenJeugdzaken } from '../bff/jeugdzaakeinde';

// De eigen Jeugdzaken die zonder besluit dichtgingen (`GET /api/jeugd/werkvoorraad/gesloten`, R-096 van jeugd). Alleen synthetisch.
// Elke andere export dan `schema` is een voorbeeld.

export const schema = geslotenJeugdzakenSchema;

export const geslotenJeugdzaken: GeslotenJeugdzaken = [
  {
    id: 'JA-1',
    zaaknummer: '2026-000041',
    voorziening: 'ambulante jeugdhulp',
    geslotenOp: '2027-02-17',
    reden: 'dubbel',
  },
  {
    id: 'JA-9',
    zaaknummer: '2026-000033',
    voorziening: 'ambulante jeugdhulp',
    geslotenOp: '2027-02-04',
    reden: 'overleden',
  },
];

export const geenGeslotenJeugdzaken: GeslotenJeugdzaken = [];
