import { type EigenDocument, eigenDocumentenSchema } from '../bff';

// Wat de consulent met de inwoner deelde (`GET /api/portaal/meldingen/:id/documenten`, R-018).
// Alleen synthetisch, met vaste datums. De componenttests (`../App.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = eigenDocumentenSchema;

export const documenten: EigenDocument[] = [
  {
    id: 'DOC-3',
    soort: 'offerte',
    onderwerp: 'traplift',
    mediatype: 'application/pdf',
    grootte: 122_880,
    gedeeldOp: '2026-10-30T10:00:00.000Z',
  },
];

export const geenDocumenten: EigenDocument[] = [];
