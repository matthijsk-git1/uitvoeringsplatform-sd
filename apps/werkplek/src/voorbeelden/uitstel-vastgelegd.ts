import type { z } from 'zod';
import { uitstelVastgelegdSchema } from '../bff/besluit';

// Het antwoord op `POST /api/meldingen/:id/beschikking/uitstel` (R-089). Alleen synthetisch. Elke andere export dan `schema` is een voorbeeld.

export const schema = uitstelVastgelegdSchema;

export const eenWeekUitstel: z.infer<typeof schema> = {
  aanvraag: 'A-6',
  melding: 'M-6',
  uitersteDatum: '2026-12-08',
};

/** Voorbij de feestdagentabel (ADR-0015): het nieuwe einde is niet te bepalen. */
export const uitstelZonderEinddatum: z.infer<typeof schema> = { ...eenWeekUitstel, uitersteDatum: null };
