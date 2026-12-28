import { z } from 'zod';

/** Een zaak in een lijst of een bevestiging: het ID voor de link, het zaaknummer om te tonen (R-051 van wmo-melding). Verder niets. */
export const zaakverwijzingSchema = z.object({ id: z.string(), zaaknummer: z.string() }).strict();
export type Zaakverwijzing = z.infer<typeof zaakverwijzingSchema>;
