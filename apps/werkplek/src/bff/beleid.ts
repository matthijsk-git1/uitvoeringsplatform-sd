import { z } from 'zod';
import { haal } from '../sessie';
import { json } from './basis';
import { kijkNa, wieSchema, wijzig } from './beheer';
import { beleidsgevolgenSchema, beleidsvoorstelSchema, type Beleidswens, geldendBeleidSchema } from './voorstellen';

// Het beleid voor bijzondere bijstand: wat er geldt, en nieuw beleid voorstellen (`/api/beheer/inrichting/beleid`; R-080, ADR-0052). Alleen met de rol
// `beheerder`. De schema's volgen precies de vaste velden van de API (`BELEID_VELDEN` in apps/api/src/beheer/application/beleid-beheren.ts). `strict`: komt
// er in de API een veld bij, dan faalt het scherm hardop, en niet stil.

export const beleidSchema = z
  .object({
    /** Null: de gemeente behandelt nog geen bijzondere bijstand op dit platform. */
    beleid: z
      .object({
        /** Vanaf deze maand; `beleid` is null in een maand zonder beleid. */
        perioden: z.array(
          z.object({ vanaf: z.string(), totEnMet: z.string(), beleid: geldendBeleidSchema.nullable() }).strict(),
        ),
        /** Van deze maand, in centen; null als het er niet is. */
        landelijkDrempelbedrag: z.number().nullable(),
        /** De laatste vastlegging; een voorstel stuurt haar mee. */
        versie: z.number(),
        voorstel: beleidsvoorstelSchema.nullable(),
        /** De laatste eerst. */
        wijzigingen: z.array(
          z
            .object({
              tijdstip: z.string(),
              /** Wie het goedkeurde, of null als het buiten de werkplek om gebeurde. */
              door: wieSchema.nullable(),
              ingangsdag: z.string(),
              laatsteDag: z.string(),
              bron: z.string(),
              voorstel: z.object({ door: wieSchema, waarom: z.string() }).strict().nullable(),
            })
            .strict(),
        ),
        meer: z.boolean(),
      })
      .strict()
      .nullable(),
  })
  .strict();
export type Beleidsantwoord = z.infer<typeof beleidSchema>;
export type Beleidsoverzicht = NonNullable<Beleidsantwoord['beleid']>;

const PAD = '/api/beheer/inrichting/beleid';

/** Twee auditregels: het beleid, en de geschiedenis. */
export async function haalBeleid(): Promise<Beleidsantwoord> {
  return json(await haal(PAD), beleidSchema);
}

/** Oud naast nieuw. De API legt niets vast, en weigert al wat niet kan. */
export const kijkBeleidNa = (wens: Beleidswens) => kijkNa(`${PAD}/voorstellen/gevolgen`, wens, beleidsgevolgenSchema);

export const stelBeleidVoor = (beleid: Beleidswens, waarom: string, versie: number) =>
  wijzig('POST', `${PAD}/voorstellen`, { beleid, waarom, versie });

/** Een open voorstel, ook dat van een collega. */
export const trekBeleidsvoorstelIn = (nummer: number) => wijzig('POST', `${PAD}/voorstellen/${nummer}/intrekken`, {});
