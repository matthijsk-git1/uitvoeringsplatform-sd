import { type EigenJeugdaanvraag, eigenJeugdaanvragenSchema } from '../bff';
import { jeugdaanvraag, jeugdaanvraagMetBesluit } from './jeugdaanvraag';

// De aanvragen voor jeugdhulp die een ouder deed (`GET /api/portaal/jeugd/aanvragen`, R-039).
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = eigenJeugdaanvragenSchema;

const { id, voornaam, voorziening, datumVanOntvangst, beslissing, besluit } = jeugdaanvraag;

export const eigenJeugdaanvragen: EigenJeugdaanvraag[] = [
  { id, voornaam, voorziening, datumVanOntvangst, beslissing, besluit },
];

export const eigenJeugdaanvragenMetBesluit: EigenJeugdaanvraag[] = [
  { id, voornaam, voorziening, datumVanOntvangst, beslissing, besluit: jeugdaanvraagMetBesluit.besluit },
];

export const geenJeugdaanvragen: EigenJeugdaanvraag[] = [];
