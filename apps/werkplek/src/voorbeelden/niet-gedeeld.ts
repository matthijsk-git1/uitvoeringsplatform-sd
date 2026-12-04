import type { z } from 'zod';
import { nietGedeeldSchema } from '../bff/verslag';

// Voorbeelden van een weigering bij delen met de inwoner: de 422 van `POST /api/meldingen/:id/verslag/verstrekken`
// zoals de API hem geeft, met de reden als veld naast de zin (ADR-0028, aanvulling 2026-11-14). Verwerken van een
// correctie (`.../correcties/:c/verwerken`) geeft een 422 in dezelfde vorm. Het scherm leest de reden, niet de zin.
// `voorbeelden.test.ts` haalt elk door `schema`. Elke andere export hier is een voorbeeld.

export const schema = nietGedeeldSchema;

type NietGedeeld = z.infer<typeof nietGedeeldSchema>;

/** Onderwerp f en g zijn leeg (R-014, punt 5). */
export const legeOnderwerpen: NietGedeeld = {
  statusCode: 422,
  error: 'Unprocessable Entity',
  message: 'Ongeldige invoer: onderwerp f, g leeg',
  reden: 'leeg onderwerp',
  leeg: ['f', 'g'],
};

/** De cliënt stemde niet in met berichten via het portaal (B-007 art. 2:8). */
export const geenInstemming: NietGedeeld = {
  statusCode: 422,
  error: 'Unprocessable Entity',
  message: 'Ongeldige invoer: verstrekken per post is nog niet mogelijk',
  reden: 'geen instemming',
};

/** Er is nog niets opgeslagen. */
export const zonderVerslag: NietGedeeld = {
  statusCode: 422,
  error: 'Unprocessable Entity',
  message: 'Ongeldige invoer: er is nog geen verslag',
  reden: 'geen verslag',
};

/** Verwerken met dezelfde onderwerpen als de laatste versie (R-017): dan is niet overnemen met uitleg de weg. */
export const geenWijziging: NietGedeeld = {
  statusCode: 422,
  error: 'Unprocessable Entity',
  message: 'Ongeldige invoer: het verslag verandert niet; neem de correctie dan niet over, met uitleg',
  reden: 'geen wijziging',
};

/**
 * Verwerken met een onderwerp dat niet klopt, zoals niet van toepassing zonder reden (R-012), met het onderwerp als
 * veld (ADR-0028, aanvulling 2026-12-04).
 */
export const ongeldigOnderwerp: NietGedeeld = {
  statusCode: 422,
  error: 'Unprocessable Entity',
  message: 'Ongeldige invoer: onderwerp d: reden ontbreekt',
  reden: 'ongeldig onderwerp',
  onderwerp: 'd',
};

/** Verwerken met een letter die de API niet kent: dan noemt hij geen onderwerp. */
export const onbekendOnderwerp: NietGedeeld = {
  statusCode: 422,
  error: 'Unprocessable Entity',
  message: 'Ongeldige invoer: onbekend onderwerp h',
  reden: 'ongeldig onderwerp',
};
