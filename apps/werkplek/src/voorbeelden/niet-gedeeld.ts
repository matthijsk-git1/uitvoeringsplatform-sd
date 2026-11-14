import type { z } from 'zod';
import { nietGedeeldSchema } from '../bff/verslag';

// Voorbeelden van een weigering bij delen met de inwoner: de 422 van `POST /api/meldingen/:id/verslag/verstrekken`
// zoals de API hem geeft, met de reden als veld naast de zin (ADR-0028, aanvulling 2026-11-14). Het scherm leest de
// reden, niet de zin. `voorbeelden.test.ts` haalt elk door `schema`. Elke andere export hier is een voorbeeld.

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
