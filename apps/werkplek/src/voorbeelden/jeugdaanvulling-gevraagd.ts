import type { z } from 'zod';
import { jeugdaanvullingGevraagdSchema } from '../bff/jeugdbesluit';

// Het antwoord op `POST /api/jeugd/aanvragen/:id/besluit/aanvulverzoek` (R-094 van jeugd). Alleen synthetisch. Elke andere export dan `schema` is een
// voorbeeld.

export const schema = jeugdaanvullingGevraagdSchema;

export const jeugdaanvullingMetBericht: z.infer<typeof schema> = {
  id: 'JA-1',
  uiterlijk: '2027-02-24',
  kanaal: 'portaal',
};

export const jeugdaanvullingMetBrief: z.infer<typeof schema> = { ...jeugdaanvullingMetBericht, kanaal: 'post' };
