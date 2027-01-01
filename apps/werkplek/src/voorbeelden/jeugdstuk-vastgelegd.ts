import type { z } from 'zod';
import { jeugdstukVastgelegdSchema } from '../bff/jeugdbesluit';

// Het antwoord op `POST /api/jeugd/aanvragen/:id/besluit/aanvulling` (R-094 van jeugd). Alleen synthetisch. Elke andere export dan `schema` is een
// voorbeeld.

export const schema = jeugdstukVastgelegdSchema;

export const eersteJeugdstukVastgelegd: z.infer<typeof schema> = {
  id: 'JA-1',
  ontvangenOp: '2027-02-22',
  stand: 'wacht',
};
