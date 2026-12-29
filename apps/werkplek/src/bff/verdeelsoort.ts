import { z } from 'zod';

/** Hoe een team van de Wmo nieuwe meldingen verdeelt (R-009, R-076; `VERDEELKEUZES` in apps/api/src/beheer/domain/verdeelregel-wijzigen.ts). */
export const VERDEELKEUZES = ['caseload', 'geen'] as const;
export const verdeelkeuzeSchema = z.enum(VERDEELKEUZES);
export type Verdeelkeuze = z.infer<typeof verdeelkeuzeSchema>;

/** In wat er veranderde ook `wijk`: één consulent per wijk. Die regel is er niet meer (R-082, ADR-0027, aanvulling 2026-12-29). */
export const verdeelsoortSchema = z.enum([...VERDEELKEUZES, 'wijk']);
export type Verdeelsoort = z.infer<typeof verdeelsoortSchema>;
