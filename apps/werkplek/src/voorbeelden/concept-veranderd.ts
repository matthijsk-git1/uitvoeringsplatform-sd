import type { z } from 'zod';
import { conceptVeranderdSchema } from '../bff/verslag';

// De 409 van delen (`POST /api/meldingen/:id/verslag/verstrekken`) en van verwerken (`.../correcties/:c/verwerken`)
// als het concept is opgeslagen nadat het scherm het ophaalde, in een ander tabblad of door een collega (besluit B5,
// #257; ADR-0028, aanvulling 2026-12-04). `voorbeelden.test.ts` haalt elk door `schema`.

export const schema = conceptVeranderdSchema;

/** Het concept is intussen opgeslagen; er is niets gedeeld of verwerkt. */
export const conceptVeranderd: z.infer<typeof conceptVeranderdSchema> = {
  statusCode: 409,
  error: 'Conflict',
  message: 'Het concept is intussen opgeslagen',
  reden: 'concept veranderd',
};
