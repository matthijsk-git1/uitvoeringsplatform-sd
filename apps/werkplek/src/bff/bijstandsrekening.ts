import { z } from 'zod';
import { haal } from '../sessie';
import { json } from './basis';
import { betaalstandSchema, WEIGERREDENEN } from './bijstandsbetaling';
import { type Handeling, stuurHandeling } from './handeling';
import { bijstandsaanvraagPad, bijstandszaakkopSchema } from './inkomen';

// De betaling van een aanvraag voor bijzondere bijstand, voor de consulent (R-069 van inkomen, ADR-0049). Het schema volgt precies de vaste velden van de API
// (`CONSULENTBETALING_VELDEN` in apps/api/src/inkomen/application/rekeningnummer-wijzigen.ts). Het rekeningnummer dat er staat, komt nooit mee.

export const REKENINGVERVOLGEN = ['wijzigen', 'vervangen'] as const;

export const bijstandsrekeningSchema = z
  .object({
    zaakkop: bijstandszaakkopSchema,
    aanvraag: z.string(),
    zaaknummer: z.string(),
    /** Welk rekeningnummer er geldt; het scherm stuurt dit terug bij het vastleggen. */
    rekening: z.number().int(),
    /** Null zolang er geen betaling is. */
    stand: betaalstandSchema.nullable(),
    weigerreden: z.enum(WEIGERREDENEN).nullable(),
    afhandeling: z.object({ betaaldOp: z.string(), toelichting: z.string() }).strict().nullable(),
    uiterlijk: z.string().nullable(),
    dringend: z.boolean(),
    mogelijk: z.enum(REKENINGVERVOLGEN).nullable(),
  })
  .strict();
export type Bijstandsrekening = z.infer<typeof bijstandsrekeningSchema>;

/** Undefined als de aanvraag niet bestaat of niet aan jou is toegewezen (404). */
export async function haalBijstandsrekening(id: string): Promise<Bijstandsrekening | undefined> {
  const antwoord = await haal(`${bijstandsaanvraagPad(id)}/betaling`);
  if (antwoord.status === 404) return undefined;
  return json(antwoord, bijstandsrekeningSchema);
}

/** Bij `vervangen` komt er een nieuwe betaling; anders vervalt een vrijgave die nog niet is aangeboden. */
export const legRekeningnummerVast = (
  { aanvraag, rekening, mogelijk }: Bijstandsrekening,
  rekeningnummer: string,
): Promise<Handeling<Bijstandsrekening>> =>
  stuurHandeling(
    'POST',
    `${bijstandsaanvraagPad(aanvraag)}/${mogelijk === 'vervangen' ? 'vervangende-betaling' : 'rekeningnummer'}`,
    { gezien: rekening, rekeningnummer },
    bijstandsrekeningSchema,
  );
