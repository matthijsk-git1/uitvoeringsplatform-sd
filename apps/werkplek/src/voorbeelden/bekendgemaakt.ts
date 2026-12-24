import { type Bekendgemaakt, bekendgemaaktSchema } from '../bff/besluit';

// Het antwoord na vaststellen en bekendmaken, zoals de BFF het geeft (`POST /api/besluiten/:aanvraag/vaststellen`,
// R-030): vaste velden, zonder de tekst van de beschikking. Alleen synthetisch. `voorbeelden.test.ts` haalt elk door
// `schema`. Elke andere export hier is een voorbeeld.

export const schema = bekendgemaaktSchema;

export const bekendgemaaktBinnenTermijn: Bekendgemaakt = {
  aanvraag: 'A-6',
  melding: 'M-6',
  stand: 'bekendgemaakt',
  dagtekening: '2026-11-24',
  bekendgemaaktOp: '2026-11-24T10:00:00.000Z',
  uitersteDatum: '2026-12-01',
  binnenBeslistermijn: true,
};

/** Een aanvraag buiten de feestdagentabel (#505): of het binnen de beslistermijn was, is niet te bepalen. */
export const bekendgemaaktZonderEinddatum: Bekendgemaakt = {
  ...bekendgemaaktBinnenTermijn,
  uitersteDatum: null,
  binnenBeslistermijn: null,
};
