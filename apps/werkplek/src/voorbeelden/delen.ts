import { type Verstrekt, verstrektSchema } from '../bff/verslag';

// Voorbeelden van het antwoord op delen met de inwoner (`POST /api/meldingen/:id/verslag/verstrekken`, R-014).
// Alleen synthetisch, met vaste datums. De componenttests en het schermenboek lezen dezelfde voorbeelden;
// `voorbeelden.test.ts` haalt elk door `schema`. Elke andere export hier is een voorbeeld.

export const schema = verstrektSchema;

/** Gedeeld op 16 november 2026 om 14.05 uur: versie 1, aan de cliënt P-1. */
export const gedeeld: Verstrekt = {
  verslag: 'V-1',
  versie: 1,
  verstrektOp: '2026-11-16T13:05:00.000Z',
  verstrektAan: 'P-1',
};
