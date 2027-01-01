import type { z } from 'zod';
import { stukVastgelegdSchema } from '../bff/besluit';

// Het antwoord op `POST /api/meldingen/:id/beschikking/aanvulling` (R-090). Alleen synthetisch. Elke andere export dan `schema` is een voorbeeld.

export const schema = stukVastgelegdSchema;

export const eersteStukVastgelegd: z.infer<typeof schema> = {
  aanvraag: 'A-6',
  melding: 'M-6',
  ontvangenOp: '2026-11-23',
  stand: 'wacht',
};

export const laatsteStukVastgelegd: z.infer<typeof schema> = {
  ...eersteStukVastgelegd,
  ontvangenOp: '2026-11-25',
  stand: 'compleet',
};
