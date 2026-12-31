import type { z } from 'zod';
import { jeugduitstelVastgelegdSchema } from '../bff/jeugdbesluit';

// Het antwoord op `POST /api/jeugd/aanvragen/:id/besluit/uitstel` (R-094 van jeugd). Alleen synthetisch. Elke andere export dan `schema` is een
// voorbeeld.

export const schema = jeugduitstelVastgelegdSchema;

export const tweeWekenUitstel: z.infer<typeof schema> = { id: 'JA-1', uitersteDatum: '2027-04-19' };
