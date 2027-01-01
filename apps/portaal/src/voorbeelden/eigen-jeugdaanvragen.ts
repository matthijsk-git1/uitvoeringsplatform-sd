import { type EigenJeugdaanvraag, eigenJeugdaanvragenSchema } from '../bff';
import {
  jeugdaanvraag,
  jeugdaanvraagIngetrokken,
  jeugdaanvraagMetBesluit,
  jeugdaanvraagWachtOpAanvulling,
} from './jeugdaanvraag';

// De aanvragen voor jeugdhulp die een ouder deed (`GET /api/portaal/jeugd/aanvragen`, R-039).
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = eigenJeugdaanvragenSchema;

const { id, zaaknummer, voornaam, voorziening, datumVanOntvangst, beslissing, besluit, intrekking } = jeugdaanvraag;

const aanvraag: EigenJeugdaanvraag = {
  id,
  zaaknummer,
  voornaam,
  voorziening,
  datumVanOntvangst,
  beslissing,
  besluit,
  intrekking,
};

export const eigenJeugdaanvragen: EigenJeugdaanvraag[] = [aanvraag];

export const eigenJeugdaanvragenMetBesluit: EigenJeugdaanvraag[] = [
  { ...aanvraag, besluit: jeugdaanvraagMetBesluit.besluit },
];

export const eigenJeugdaanvragenIngetrokken: EigenJeugdaanvraag[] = [
  { ...aanvraag, intrekking: jeugdaanvraagIngetrokken.intrekking },
];

/** De gemeente wacht op een aanvulling (R-094). */
export const eigenJeugdaanvragenWachtOpAanvulling: EigenJeugdaanvraag[] = [
  { ...aanvraag, beslissing: jeugdaanvraagWachtOpAanvulling.beslissing },
];

export const geenJeugdaanvragen: EigenJeugdaanvraag[] = [];
