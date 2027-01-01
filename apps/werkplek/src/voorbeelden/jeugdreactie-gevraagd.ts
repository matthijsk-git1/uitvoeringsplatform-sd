import type { z } from 'zod';
import { jeugdreactieGevraagdSchema } from '../bff/jeugdbesluit';

// Het antwoord op `POST /api/jeugd/aanvragen/:id/besluit/reactieverzoek` (R-094 van jeugd). Alleen synthetisch. Elke andere export dan `schema` is een
// voorbeeld.

export const schema = jeugdreactieGevraagdSchema;

export const ouderGevraagdMetBericht: z.infer<typeof schema> = {
  id: 'JA-1',
  uiterlijk: '2027-02-24',
  kanaal: 'portaal',
};

export const ouderGevraagdMetBrief: z.infer<typeof schema> = { ...ouderGevraagdMetBericht, kanaal: 'post' };
