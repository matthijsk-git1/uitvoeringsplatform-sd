import { z } from 'zod';

/** Van wie de zaak is (R-052 van wmo-melding): alleen naam en geboortedatum, en alleen voor de consulent van de zaak. */
export const cliëntSchema = z.object({ naam: z.string().nullable(), geboortedatum: z.iso.date().nullable() }).strict();

export type Cliënt = z.infer<typeof cliëntSchema>;
