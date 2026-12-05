import { z } from 'zod';
import { json } from './basis';

// Mijn taken (W7): de open taken van de meldingen die aan jou zijn toegewezen (`GET /api/taken`, ADR-0029, aanvulling
// 2026-12-05). De API schrijft per getoonde melding een auditregel `raadplegen` met het doel `onderzoek`.

const mijnTaakSchema = z.object({
  id: z.string(),
  soort: z.enum(['mogelijke dubbele persoon', 'overdracht', 'correctieverzoek']),
  melding: z.string(),
  correctieverzoek: z.string().nullable(),
  /** Wanneer de taak ontstond (ISO). */
  sinds: z.string(),
});

export const mijnTakenSchema = z.object({ taken: z.array(mijnTaakSchema) });

export type MijnTaken = z.infer<typeof mijnTakenSchema>;
export type MijnTaak = MijnTaken['taken'][number];

export async function haalTaken(): Promise<MijnTaken> {
  return json(await fetch('/api/taken'), mijnTakenSchema);
}
