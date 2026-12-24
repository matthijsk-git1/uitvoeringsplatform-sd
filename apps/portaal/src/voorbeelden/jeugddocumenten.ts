import { type EigenJeugddocument, eigenJeugddocumentenSchema } from '../bff';

// Wat de gemeente bij een aanvraag voor jeugdhulp met de ouder deelde (`GET /api/portaal/jeugd/aanvragen/:id/documenten`,
// R-042). Alleen synthetisch, met vaste datums. Elke andere export dan `schema` is een voorbeeld.

export const schema = eigenJeugddocumentenSchema;

export const jeugddocumenten: EigenJeugddocument[] = [
  {
    id: 'JD-1',
    soort: 'informatie van school',
    mediatype: 'application/pdf',
    grootte: 245_760,
    gedeeldOp: '2026-11-24T09:00:00.000Z',
  },
];

export const geenJeugddocumenten: EigenJeugddocument[] = [];
