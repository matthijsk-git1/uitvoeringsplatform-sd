import type { z } from 'zod';
import { metPeildatum } from '../adres';
import { CSRF, json } from './basis';
import { werkvoorraadregelSchema } from './werkvoorraad';

// Eén melding: ophalen en oppakken.

/**
 * Eén melding (`GET /api/meldingen/:id`). Nu nog dezelfde velden als een regel van de werkvoorraad; wat de
 * melding meer heeft, komt hier bij, zonder dat de werkvoorraad verandert.
 */
export const meldingSchema = werkvoorraadregelSchema.extend({});

export type Melding = z.infer<typeof meldingSchema>;

/** Eén melding; undefined als die niet bestaat of niet aan jou is toegewezen (404, ADR-0015). */
export async function haalMelding(id: string, peildatum?: string): Promise<Melding | undefined> {
  const antwoord = await fetch(metPeildatum(`/api/meldingen/${encodeURIComponent(id)}`, peildatum));
  if (antwoord.status === 404) return undefined;
  return json(antwoord, meldingSchema);
}

/** Geeft de HTTP-status terug; de aanroeper beslist wat 404 of 409 betekent. */
export async function pakOp(id: string): Promise<number> {
  const antwoord = await fetch(`/api/meldingen/${encodeURIComponent(id)}/oppakken`, { method: 'POST', headers: CSRF });
  return antwoord.status;
}
