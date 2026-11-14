import { z } from 'zod';
import { metPeildatum } from '../adres';
import { CSRF, json } from './basis';

// Eén melding: ophalen en oppakken. Een regel van de werkvoorraad heeft dezelfde vorm.

const termijnstatusSchema = z.enum(['ruim', 'let op', 'vandaag', 'verstreken']);
export const meldingSchema = z.object({
  id: z.string(),
  meldingsdatum: z.string(),
  status: z.enum(['nieuw', 'in behandeling', 'afgerond']),
  einddatum: z.string().nullable(),
  termijnstatus: termijnstatusSchema.nullable(),
  resterendeDagen: z.number().int().nullable(),
  uitleg: z.string(),
});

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
