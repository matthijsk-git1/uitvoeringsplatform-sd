import { z } from 'zod';
import type { GemeenteDatabases } from '../../gemeente/gemeente-databases.js';
import { type Gezagsbron, metTijdslimiet } from '../application/gezagsbron.js';
import { gezagsaanwijzingenUit } from './database/gezagsaanwijzingen.js';
import { NagebootsteGezagsbron } from './nagebootste-gezagsbron.js';

// Welke gezagsbron de API gebruikt (ADR-0043; dreigingsmodel `jeugd.md` JG-E2). Er is er nu één, en die is nagebootst. Ze
// start alleen als iemand dat uitdrukkelijk zegt: zonder `GEZAGSBRON` start de API niet. Er is geen waarde die de toets
// uitzet.

const schema = z.object({ GEZAGSBRON: z.enum(['nagebootst']) });

export function kiesGezagsbron(
  omgeving: Readonly<Record<string, string | undefined>>,
  databases: GemeenteDatabases,
): Gezagsbron {
  if (!schema.safeParse(omgeving).success) throw new Error('Ongeldige of ontbrekende configuratie: GEZAGSBRON');
  return metTijdslimiet(new NagebootsteGezagsbron(gezagsaanwijzingenUit(databases)));
}
