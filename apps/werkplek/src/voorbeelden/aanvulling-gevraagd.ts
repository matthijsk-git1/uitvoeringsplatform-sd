import type { z } from 'zod';
import { aanvullingGevraagdSchema } from '../bff/besluit';

// Het antwoord op `POST /api/meldingen/:id/beschikking/aanvulverzoek` (R-090). Alleen synthetisch. Elke andere export dan `schema` is een voorbeeld.

export const schema = aanvullingGevraagdSchema;

export const aanvullingMetBericht: z.infer<typeof schema> = {
  aanvraag: 'A-6',
  melding: 'M-6',
  uiterlijk: '2026-11-26',
  kanaal: 'portaal',
};

export const aanvullingMetBrief: z.infer<typeof schema> = { ...aanvullingMetBericht, kanaal: 'post' };
