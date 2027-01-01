import { z } from 'zod';
import { metPeildatum } from '../adres';
import { json } from './basis';
import { haal } from '../sessie';

// De werkvoorraad van de consulent: de meldingen die aan jou zijn toegewezen, elk als regel met de termijn.

// `onderzoek uitgevoerd`: na de eerste verstrekking van het verslag (R-002, R-013; besluit 9).
// `staat stil`: de gemeente wacht op een aanvulling van de aanvraag (R-090 van wmo-aanvraag); er is dan geen einddatum.
const termijnstatusSchema = z.enum(['ruim', 'let op', 'vandaag', 'verstreken', 'onderzoek uitgevoerd', 'staat stil']);

/** Eén regel van de werkvoorraad. Het schema van één melding (`./melding.ts`) breidt dit uit. */
export const werkvoorraadregelSchema = z.object({
  id: z.string(),
  /** Het nummer waaronder inwoner en gemeente de zaak kennen (R-051); alleen om te tonen. */
  zaaknummer: z.string(),
  meldingsdatum: z.string(),
  /** `gesloten` is afgeleid (R-092 van wmo-aanvraag): na het weer openen staat de zaak waar ze stond. */
  status: z.enum(['nieuw', 'in behandeling', 'afgerond', 'gesloten']),
  /** Welke termijn `einddatum`, `termijnstatus` en `uitleg` beschrijven: met een aanvraag de beslistermijn (R-027). */
  termijn: z.enum(['onderzoekstermijn', 'beslistermijn']),
  einddatum: z.string().nullable(),
  termijnstatus: termijnstatusSchema.nullable(),
  resterendeDagen: z.number().int().nullable(),
  uitleg: z.string(),
});

/** Is er aan de zaak zelf niets meer te doen? Dan loopt er ook geen termijn. */
export const isKlaar = ({ status }: { status: Meldingsregel['status'] }): boolean =>
  status === 'afgerond' || status === 'gesloten';

export type Meldingsregel = z.infer<typeof werkvoorraadregelSchema>;

/** De stand en de termijn in de kop van elk onderdeel van de zaak (`ZAAKKOP_VELDEN` in de API; R-052). */
export const zaakkopSchema = werkvoorraadregelSchema.pick({
  status: true,
  termijn: true,
  termijnstatus: true,
  resterendeDagen: true,
});
export type Zaakkop = z.infer<typeof zaakkopSchema>;

/** De soorten taken bij een melding (ADR-0029, R-032); de laatste drie leidt de API af uit het besluit. */
export const taaksoortSchema = z.enum([
  'mogelijke dubbele persoon',
  'overdracht',
  'correctieverzoek',
  'retourbericht',
  'besluit teruggestuurd',
  'besluit opnieuw aanbieden',
  'besluit versturen',
]);

/** Op wie een melding wacht (R-004, AUD-065); de API leidt het af. */
export const WACHT_OP = ['consulent', 'inwoner', 'toetser', 'besluitvormer', 'teamleider'] as const;
export const wachtOpSchema = z.enum(WACHT_OP);

export const werkvoorraadSchema = z.object({
  peildatum: z.string(),
  meldingen: z.array(werkvoorraadregelSchema.extend({ wachtOp: wachtOpSchema, taken: z.array(taaksoortSchema) })),
});

/** De eigen afgeronde meldingen, nog zes weken na het afronden (R-004); alleen opgehaald als de consulent de lijst opent. */
export const afgerondSchema = z.object({
  peildatum: z.string(),
  zaken: z.array(
    z
      .object({
        id: z.string(),
        zaaknummer: z.string(),
        meldingsdatum: z.string(),
        afgerondOp: z.string(),
        wijze: z.enum(['besluit bekendgemaakt', 'aanvraag ingetrokken', 'doorgestuurd', 'zaak gesloten']),
      })
      .strict(),
  ),
});
export type Afgerond = z.infer<typeof afgerondSchema>;

export type Werkvoorraadregel = Werkvoorraad['meldingen'][number];
export type Werkvoorraad = z.infer<typeof werkvoorraadSchema>;

export async function haalWerkvoorraad(peildatum?: string): Promise<Werkvoorraad> {
  return json(await haal(metPeildatum('/api/werkvoorraad', peildatum)), werkvoorraadSchema);
}

export async function haalAfgerond(peildatum?: string): Promise<Afgerond> {
  return json(await haal(metPeildatum('/api/werkvoorraad/afgerond', peildatum)), afgerondSchema);
}
