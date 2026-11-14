import { z } from 'zod';
import { metPeildatum } from '../adres';
import { json } from './basis';
import { meldingSchema } from './melding';

// De werkvoorraad van de consulent: de meldingen die aan jou zijn toegewezen.

export const werkvoorraadSchema = z.object({ peildatum: z.string(), meldingen: z.array(meldingSchema) });

export type Werkvoorraad = z.infer<typeof werkvoorraadSchema>;

export async function haalWerkvoorraad(peildatum?: string): Promise<Werkvoorraad> {
  return json(await fetch(metPeildatum('/api/werkvoorraad', peildatum)), werkvoorraadSchema);
}
