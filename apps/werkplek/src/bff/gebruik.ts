import { z } from 'zod';
import { haal } from '../sessie';
import { json } from './basis';
import { teamrolSchema, wijzig } from './beheer';

// Of de gemeente telt welke schermen gebruikt worden, en de aantallen per maand (`/api/beheer/inrichting/gebruik`; R-087, ADR-0054). Alleen met de rol
// `beheerder`. De schema's volgen precies de vaste velden van de API (`GEBRUIK_VELDEN` in apps/api/src/beheer/application/gebruik-beheren.ts). `strict`:
// komt er in de API een veld bij, dan faalt het scherm hardop, en niet stil.

export const gebruikSchema = z
  .object({
    tellen: z.boolean(),
    /** Vanaf hoeveel medewerkers met een rol er geteld wordt. */
    minstens: z.number(),
    groepen: z.array(z.object({ rol: teamrolSchema, genoeg: z.boolean() }).strict()),
    /** De laatste maand eerst. */
    maanden: z.array(
      z
        .object({
          /** JJJJ-MM. */
          maand: z.string(),
          schermen: z.array(z.object({ rol: teamrolSchema, scherm: z.string(), geopend: z.number() }).strict()),
          formulieren: z.array(
            z
              .object({
                rol: teamrolSchema,
                formulier: z.string(),
                begonnen: z.number(),
                opgeslagen: z.number(),
                nietOpgeslagen: z.number(),
                /** Het veld waar het vaakst iemand stopte. */
                stoptBij: z.string().nullable(),
                /** Wat het opslaan het vaakst tegenhield. */
                tegengehoudenDoor: z.string().nullable(),
              })
              .strict(),
          ),
        })
        .strict(),
    ),
  })
  .strict();
export type Gebruiksoverzicht = z.infer<typeof gebruikSchema>;
export type Maandgebruik = Gebruiksoverzicht['maanden'][number];

const PAD = '/api/beheer/inrichting/gebruik';

/** De stand en de aantallen; één auditregel. */
export async function haalGebruik(): Promise<Gebruiksoverzicht> {
  return json(await haal(PAD), gebruikSchema);
}

/** Uitzetten gooit de aantallen weg. */
export const zetTellen = (tellen: boolean) => wijzig('POST', PAD, { tellen });
