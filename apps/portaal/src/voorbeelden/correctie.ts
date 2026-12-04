import { type Correctie, correctieSchema } from '../bff';

// Eén correctieverzoek met de afhandeling (`GET .../verslag/correcties/:correctie`, R-017): nog open, verwerkt in een
// nieuwe versie, of niet overgenomen met de uitleg van de consulent.
// Alleen synthetisch, met vaste datums. De componenttests (`../App.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = correctieSchema;

export const nietOvergenomen: Correctie = {
  id: 'CV-1',
  melding: 'M-1',
  versie: 1,
  tekst: 'Die algemene voorziening past niet bij mij',
  ingediendOp: '2026-10-28T10:00:00.000Z',
  status: 'niet overgenomen',
  uitleg: 'Dit is een professionele afweging, geen feitelijke fout.',
  nieuweVersie: null,
};

export const open: Correctie = { ...nietOvergenomen, id: 'CV-2', status: 'open', uitleg: null };

export const verwerkt: Correctie = {
  ...nietOvergenomen,
  id: 'CV-3',
  status: 'verwerkt',
  uitleg: null,
  nieuweVersie: 2,
};
