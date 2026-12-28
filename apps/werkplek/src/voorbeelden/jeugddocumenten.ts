import { type Jeugddocumenten, jeugddocumentenSchema } from '../bff/jeugddocumenten';
import { kai } from './jeugdzaakkop';

// De documenten bij een aanvraag voor jeugdhulp (`GET /api/jeugd/aanvragen/:id/documenten`, R-042 van jeugd). Alleen
// synthetisch. Elke andere export dan `schema` is een voorbeeld.

export const schema = jeugddocumentenSchema;

export const geenJeugddocumenten: Jeugddocumenten = { zaaknummer: '2026-000041', zaakkop: kai, documenten: [] };

/** Eén gedeeld met de ouder, één nog niet. */
export const jeugddocumenten: Jeugddocumenten = {
  zaaknummer: '2026-000041',
  zaakkop: kai,
  documenten: [
    {
      id: 'JD-1',
      aanvraag: 'JA-1',
      soort: 'informatie van school',
      mediatype: 'application/pdf',
      grootte: 245_760,
      toegevoegdOp: '2027-02-12T09:00:00.000Z',
      vrijgegevenOp: '2027-02-13T09:00:00.000Z',
    },
    {
      id: 'JD-2',
      aanvraag: 'JA-1',
      soort: 'verslag van een hulpverlener',
      mediatype: 'application/pdf',
      grootte: 1_572_864,
      toegevoegdOp: '2027-02-15T11:00:00.000Z',
      vrijgegevenOp: null,
    },
  ],
};
