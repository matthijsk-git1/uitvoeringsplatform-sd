import { type Vastgesteld, vastgesteldSchema } from '../bff/besluit';

// Het antwoord na vaststellen, zoals de BFF het geeft (`POST /api/besluiten/:aanvraag/vaststellen`,
// R-030): vaste velden, zonder de tekst van de beschikking. Alleen synthetisch. `voorbeelden.test.ts` haalt elk door
// `schema`. Elke andere export hier is een voorbeeld.

export const schema = vastgesteldSchema;

export const bekendgemaaktBinnenTermijn: Vastgesteld = {
  aanvraag: 'A-6',
  melding: 'M-6',
  zaaknummer: '2026-000006',
  stand: 'bekendgemaakt',
  dagtekening: '2026-11-24',
  bekendgemaaktOp: '2026-11-24T10:00:00.000Z',
  uitersteDatum: '2026-12-01',
  binnenBeslistermijn: true,
};

/** Een aanvraag buiten de feestdagentabel (#505): of het binnen de beslistermijn was, is niet te bepalen. */
export const bekendgemaaktZonderEinddatum: Vastgesteld = {
  ...bekendgemaaktBinnenTermijn,
  uitersteDatum: null,
  binnenBeslistermijn: null,
};

/** Zonder instemming met het portaal: vastgesteld, en de brief moet nog op de post. */
export const vastgesteldVoorDePost: Vastgesteld = {
  ...bekendgemaaktBinnenTermijn,
  stand: 'vastgesteld, nog te versturen',
  bekendgemaaktOp: null,
  binnenBeslistermijn: null,
};
