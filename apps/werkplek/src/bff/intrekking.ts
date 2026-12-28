import { z } from 'zod';

/** Hoe de aanvrager liet weten dat hij niet verder wil (`INTREKWEGEN` in de API; R-048 van wmo-aanvraag, R-049 van jeugd). */
export const INTREKWEGEN = ['brief', 'e-mail', 'telefoon', 'balie'] as const;
export const intrekwegSchema = z.enum(INTREKWEGEN);
export type Intrekweg = z.infer<typeof intrekwegSchema>;
