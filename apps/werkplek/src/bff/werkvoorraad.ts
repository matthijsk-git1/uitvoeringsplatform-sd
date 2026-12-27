import { z } from 'zod';
import { metPeildatum } from '../adres';
import { json } from './basis';
import { haal } from '../sessie';

// De werkvoorraad van de consulent: de meldingen die aan jou zijn toegewezen, elk als regel met de termijn.

// `onderzoek uitgevoerd`: na de eerste verstrekking van het verslag (R-002, R-013; besluit 9).
const termijnstatusSchema = z.enum(['ruim', 'let op', 'vandaag', 'verstreken', 'onderzoek uitgevoerd']);

/** Eén regel van de werkvoorraad. Het schema van één melding (`./melding.ts`) breidt dit uit. */
export const werkvoorraadregelSchema = z.object({
  id: z.string(),
  /** Het nummer waaronder inwoner en gemeente de zaak kennen (R-051); alleen om te tonen. */
  zaaknummer: z.string(),
  meldingsdatum: z.string(),
  status: z.enum(['nieuw', 'in behandeling', 'afgerond']),
  /** Welke termijn `einddatum`, `termijnstatus` en `uitleg` beschrijven: met een aanvraag de beslistermijn (R-027). */
  termijn: z.enum(['onderzoekstermijn', 'beslistermijn']),
  einddatum: z.string().nullable(),
  termijnstatus: termijnstatusSchema.nullable(),
  resterendeDagen: z.number().int().nullable(),
  uitleg: z.string(),
});

/** De stand en de termijn in de kop van elk onderdeel van de zaak (`ZAAKKOP_VELDEN` in de API; R-052). */
export const zaakkopSchema = werkvoorraadregelSchema.pick({
  status: true,
  termijn: true,
  termijnstatus: true,
  resterendeDagen: true,
});
export type Zaakkop = z.infer<typeof zaakkopSchema>;

export const werkvoorraadSchema = z.object({
  peildatum: z.string(),
  meldingen: z.array(werkvoorraadregelSchema.extend({ besluitTeruggestuurd: z.literal(true).optional() })),
});

export type Werkvoorraadregel = Werkvoorraad['meldingen'][number];
export type Werkvoorraad = z.infer<typeof werkvoorraadSchema>;

export async function haalWerkvoorraad(peildatum?: string): Promise<Werkvoorraad> {
  return json(await haal(metPeildatum('/api/werkvoorraad', peildatum)), werkvoorraadSchema);
}
