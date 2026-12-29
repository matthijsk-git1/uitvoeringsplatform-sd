import { z } from 'zod';

/** Hoe een team van de Wmo nieuwe meldingen verdeelt (R-009, R-076; `VERDEELSOORTEN` in apps/api/src/wmo-melding/domain/verdeelregel.ts). */
export const verdeelsoortSchema = z.enum(['wijk', 'caseload', 'geen']);
export type Verdeelsoort = z.infer<typeof verdeelsoortSchema>;
