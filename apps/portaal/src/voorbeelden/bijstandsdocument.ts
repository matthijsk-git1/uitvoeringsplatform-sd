import { type Bijstandsdocument, bijstandsdocumentSchema } from '../bff';

// Het antwoord na het toevoegen van het besluit van de Raad (`POST /api/portaal/inkomen/aanvragen/:id/documenten`, R-060 van inkomen).
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = bijstandsdocumentSchema;

export const besluitVanDeRaad: Bijstandsdocument = {
  id: 'ID-1',
  soort: 'besluit van de Raad',
  toegevoegdOp: '2027-02-10T09:30:00.000Z',
};
