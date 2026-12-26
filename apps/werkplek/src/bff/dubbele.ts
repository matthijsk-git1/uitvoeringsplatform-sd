import { z } from 'zod';
import { haal } from '../sessie';
import { json } from './basis';
import { type Handeling, stuurHandeling } from './handeling';

// Een mogelijke dubbele persoon beoordelen (R-006, AUD-076). Van de andere persoon geeft de API alleen of een gegeven gelijk is.

export const REDENEN_GEEN_DUBBELE = ['identiteit vastgesteld', 'gegevens verschillen'] as const;
export type RedenGeenDubbele = (typeof REDENEN_GEEN_DUBBELE)[number];

const overeenkomst = z.enum(['gelijk', 'verschilt', 'onbekend']);

export const vergelijkingSchema = z.object({
  taak: z.string(),
  voornamen: overeenkomst,
  postcode: overeenkomst,
  huisnummer: overeenkomst,
});

export type Vergelijking = z.infer<typeof vergelijkingSchema>;

const pad = (melding: string, taak: string) =>
  `/api/meldingen/${encodeURIComponent(melding)}/taken/${encodeURIComponent(taak)}`;

/** `GET /api/meldingen/:id/taken/:taak/vergelijking`; een andere status dan 200 gooit `BffFout`. */
export const haalVergelijking = async (melding: string, taak: string): Promise<Vergelijking> =>
  json(await haal(`${pad(melding, taak)}/vergelijking`), vergelijkingSchema);

const afgehandeldSchema = z.object({ taak: z.string(), status: z.literal('afgehandeld') });

/** `POST /api/meldingen/:id/taken/:taak/geen-dubbele`: de taak is dicht, met deze reden. Zonder keuze beslist de API (422). */
export const legGeenDubbeleVast = (
  melding: string,
  taak: string,
  reden: RedenGeenDubbele | undefined,
): Promise<Handeling<z.infer<typeof afgehandeldSchema>>> =>
  stuurHandeling('POST', `${pad(melding, taak)}/geen-dubbele`, { reden }, afgehandeldSchema);
