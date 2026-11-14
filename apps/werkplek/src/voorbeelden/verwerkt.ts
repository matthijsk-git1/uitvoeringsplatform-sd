import { type Verwerkt, verwerktSchema } from '../bff/verslag';

// Voorbeelden van het antwoord op een correctie verwerken (`POST /api/meldingen/:id/verslag/correcties/:c/verwerken`,
// R-017). Alleen synthetisch, met vaste datums. De componenttests en het schermenboek lezen dezelfde voorbeelden;
// `voorbeelden.test.ts` haalt elk door `schema`. Elke andere export hier is een voorbeeld.

export const schema = verwerktSchema;

/** Het verzoek CV-2 verwerkt in versie 2, gedeeld op 16 november 2026 om 14.20 uur. */
export const verwerkt: Verwerkt = {
  verslag: 'V-1',
  versie: 2,
  verstrektOp: '2026-11-16T13:20:00.000Z',
  verstrektAan: 'P-1',
  correctieverzoek: 'CV-2',
  status: 'verwerkt',
};
