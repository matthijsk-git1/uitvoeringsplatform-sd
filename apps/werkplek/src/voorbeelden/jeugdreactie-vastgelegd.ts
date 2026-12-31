import type { z } from 'zod';
import { jeugdreactieVastgelegdSchema } from '../bff/jeugdbesluit';

// Het antwoord op `POST /api/jeugd/aanvragen/:id/besluit/reactie` (R-094 van jeugd). Alleen synthetisch. Elke andere export dan `schema` is een
// voorbeeld.

export const schema = jeugdreactieVastgelegdSchema;

export const reactieVanDeOuder: z.infer<typeof schema> = { id: 'JA-1', gereageerdOp: '2027-02-18' };
