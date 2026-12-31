import type { z } from 'zod';
import { reactieVastgelegdSchema } from '../bff/besluit';

// Het antwoord op `POST /api/meldingen/:id/beschikking/reactie` (R-089). Alleen synthetisch. Elke andere export dan `schema` is een voorbeeld.

export const schema = reactieVastgelegdSchema;

export const reactieIsVastgelegd: z.infer<typeof schema> = {
  aanvraag: 'A-6',
  melding: 'M-6',
  gereageerdOp: '2026-11-23',
};
