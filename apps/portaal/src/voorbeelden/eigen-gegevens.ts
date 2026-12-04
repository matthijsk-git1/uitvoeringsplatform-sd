import { TESTINWONERS } from '../../../api/src/personen/adapters/testinwoners';
import { type EigenGegevens, eigenGegevensSchema } from '../bff';

// De eigen gegevens uit de gesimuleerde BRP (`GET /api/portaal/mijn-gegevens`): de testinwoner Kees uit de tabel van
// de API (een persoon uit de testset van RvIG, B-030), zonder BSN.
// Alleen synthetisch, met vaste datums. De componenttests (`../App.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = eigenGegevensSchema;

const { voornamen, achternaam, geboortedatum, straat, huisnummer, postcode, woonplaats } = TESTINWONERS.kees;

export const kees: EigenGegevens = {
  voornamen,
  achternaam,
  geboortedatum,
  adres: { straat, huisnummer, postcode, woonplaats },
  herkomst: 'brp',
};
