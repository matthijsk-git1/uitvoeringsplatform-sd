import { bijstandsformulierSchema } from '../bff';

// Wat het formulier voor bijzondere bijstand toont (`GET /api/portaal/inkomen/formulier`, R-060 van inkomen). De grens is die voor een
// alleenstaande in de eerste helft van 2027 (B-073 en B-074; infra/normen/inkomen.json).
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = bijstandsformulierSchema;

export const bijstandsformulier = { formulier: { inkomensmaand: '2027-01-01', vermogensgrens: 826_500 } };

/** Een maand later. */
export const bijstandsformulierVolgendeMaand = { formulier: { inkomensmaand: '2027-02-01', vermogensgrens: 826_500 } };

/** De gemeente richtte Inkomen niet in, of de grens voor vandaag ontbreekt. */
export const geenBijstandsformulier = { formulier: null };
