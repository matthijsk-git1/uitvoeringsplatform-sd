import { type Vastgelegd, vastgelegdSchema } from '../bff/contactmoment';

// Voorbeelden van een vastgelegd contactmoment, zoals de BFF ze geeft (`POST /api/contactmomenten`, 201; R-019).
// Alleen synthetisch, met een vast tijdstip. Het antwoord noemt nooit een BSN of naam, alleen of het aan een
// persoon hangt (CM1, CM5). De componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts`
// haalt elk door `schema`. Elke andere export hier is een voorbeeld.

export const schema = vastgelegdSchema;

/** Aan een inwoner die de gemeente kent, per telefoon, op donderdag 12 november 2026 om 16:40 (Amsterdam). */
export const contactmomentAanInwoner: Vastgelegd = {
  soort: 'contactmoment',
  id: 'c0a1b2c3-d4e5-4f60-8a7b-1c2d3e4f5a6b',
  kanaal: 'telefoon',
  onderwerp: 'algemene voorziening',
  tijdstip: '2026-11-12T15:40:00.000Z',
  aanPersoon: true,
};

/** Anoniem, aan de balie, op dezelfde dag om 09:05 (Amsterdam). */
export const anoniemContactmoment: Vastgelegd = {
  soort: 'contactmoment',
  id: 'a9b8c7d6-e5f4-4a3b-9c2d-1e0f2a3b4c5d',
  kanaal: 'balie',
  onderwerp: 'algemene voorziening',
  tijdstip: '2026-11-12T08:05:00.000Z',
  aanPersoon: false,
};
