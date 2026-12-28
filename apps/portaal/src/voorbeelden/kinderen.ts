import { TESTKINDEREN } from '../../../api/src/personen/adapters/testinwoners';
import { type Kind, kinderenSchema } from '../bff';

// De kinderen voor wie een ouder nu jeugdhulp mag aanvragen (`GET /api/portaal/jeugd/kinderen`, R-037). De sleutel is
// verzonnen: het portaal krijgt nooit een BSN.
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = kinderenSchema;

export const eenKind: Kind[] = [
  { sleutel: 'voorbeeldsleutel-van-een-kind-zonder-bsn-01', voornaam: TESTKINDEREN.kyona.voornamen, leeftijd: 7 },
];

/** Geen kind, geen gezag, twaalf jaar of ouder, of een bron die zwijgt: het portaal ziet het verschil niet. */
export const geenKinderen: Kind[] = [];
