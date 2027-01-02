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

/** Een stuk waar de gemeente om vroeg (R-063). */
export const bewijsVanInkomen: Bijstandsdocument = {
  id: 'ID-2',
  soort: 'bewijs van inkomen',
  toegevoegdOp: '2027-02-22T10:00:00.000Z',
};

/** Na de toekenning: de inwoner kreeg geld terug (V-I34). */
export const bewijsVanTeruggave: Bijstandsdocument = {
  id: 'ID-3',
  soort: 'bewijs van teruggave',
  toegevoegdOp: '2027-05-10T10:00:00.000Z',
};

/** De scan van een aanvraag op papier, door een medewerker toegevoegd (R-097). */
export const aanvraagOpPapier: Bijstandsdocument = {
  id: 'ID-4',
  soort: 'aanvraag op papier',
  toegevoegdOp: '2027-02-10T09:30:00.000Z',
};
