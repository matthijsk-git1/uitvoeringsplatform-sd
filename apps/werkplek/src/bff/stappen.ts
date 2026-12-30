import { z } from 'zod';
import { metPeildatum } from '../adres';
import { haal } from '../sessie';
import { json } from './basis';
import { WACHT_OP, werkvoorraadregelSchema } from './werkvoorraad';

// Waar ligt het werk (R-083, ADR-0053): per team en per stap hoeveel zaken er liggen, en de zaken in één stap. Er staat nooit een medewerker bij.

/** `STAPPEN` in apps/api/src/wmo-melding/domain/stap.ts, op volgorde van het werk. */
export const STAPPEN = [
  'toewijzen',
  'onderzoek',
  'aanvraag',
  'taak',
  'voorbereiden',
  'toetsen',
  'vaststellen',
  'versturen',
  'antwoord',
] as const;
const stapSchema = z.enum(STAPPEN);
export type Stap = (typeof STAPPEN)[number];

// `strictObject`: komt er in de API een veld bij, zoals een naam, dan weigert het scherm het antwoord.
export const stappenSchema = z.strictObject({
  peildatum: z.string(),
  teams: z.array(
    z.strictObject({
      id: z.string(),
      naam: z.string(),
      stappen: z.array(
        z.strictObject({
          stap: stapSchema,
          wachtOp: z.enum([...WACHT_OP, 'aanbieder']),
          aantal: z.number().int(),
          /** In dagen; null als er niets ligt. */
          langstWachtend: z.number().int().nullable(),
        }),
      ),
    }),
  ),
});
export type Stappenoverzicht = z.infer<typeof stappenSchema>;

const { termijn, einddatum, termijnstatus, resterendeDagen } = werkvoorraadregelSchema.shape;

export const zakenInStapSchema = z.strictObject({
  peildatum: z.string(),
  team: z.strictObject({ id: z.string(), naam: z.string() }),
  stap: stapSchema,
  zaken: z.array(
    z.strictObject({
      zaaknummer: z.string(),
      dagen: z.number().int(),
      /** Null bij een afgeronde zaak: dan loopt er geen termijn meer. */
      termijn: termijn.nullable(),
      einddatum,
      termijnstatus,
      resterendeDagen,
    }),
  ),
});
export type ZakenInStap = z.infer<typeof zakenInStapSchema>;

/** Een auditregel per eigen team. */
export async function haalStappen(peildatum?: string): Promise<Stappenoverzicht> {
  return json(await haal(metPeildatum('/api/teamwerkvoorraad/stappen', peildatum)), stappenSchema);
}

/** Een auditregel per zaak. Undefined bij een onbekende stap, of als je geen teamleider (meer) van dit team bent (404). */
export async function haalZakenInStap(
  team: string,
  stap: string,
  peildatum?: string,
): Promise<ZakenInStap | undefined> {
  const gekozen = stapSchema.safeParse(stap);
  if (!gekozen.success) return undefined;
  const pad = `/api/teams/${encodeURIComponent(team)}/stappen/${gekozen.data}`;
  const antwoord = await haal(metPeildatum(pad, peildatum));
  return antwoord.status === 404 ? undefined : json(antwoord, zakenInStapSchema);
}
