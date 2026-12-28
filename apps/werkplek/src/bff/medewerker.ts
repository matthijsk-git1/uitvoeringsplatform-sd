import { z } from 'zod';
import { json } from './basis';
import { haal } from '../sessie';

// Wie je bent volgens de API (`GET /api/ik`): het interne ID uit het token, met de gemeente en de rollen. Geen naam en
// geen persoonsgegevens, dus geen auditregel (`ik.controller.ts` in de API). `GET /auth/ik` van de BFF geeft geen ID.
// De zaak vergelijkt er de eigenaar van een taak mee, om "van jou" of "van een collega" te tonen; het ID zelf komt
// nooit op het scherm (plan-werkplek-zaak-en-verslag.md, open punt "Van jou" bij een taak).

export const medewerkerSchema = z.object({ id: z.string(), gemeente: z.string(), rollen: z.array(z.string()) });

export type Medewerker = z.infer<typeof medewerkerSchema>;

/** Wie je bent volgens de API; gooit `BffFout` als dat niet lukt. */
export async function haalMedewerker(): Promise<Medewerker> {
  return json(await haal('/api/ik'), medewerkerSchema);
}
