import type { z } from 'zod';
import { reactieGevraagdSchema } from '../bff/besluit';

// Het antwoord op `POST /api/meldingen/:id/beschikking/reactieverzoek` (R-089). Alleen synthetisch. Elke andere export dan `schema` is een voorbeeld.

export const schema = reactieGevraagdSchema;

export const gevraagdMetBericht: z.infer<typeof schema> = {
  aanvraag: 'A-6',
  melding: 'M-6',
  uiterlijk: '2026-11-26',
  kanaal: 'portaal',
};

export const gevraagdMetBrief: z.infer<typeof schema> = { ...gevraagdMetBericht, kanaal: 'post' };
