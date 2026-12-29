import { z } from 'zod';
import { haal } from '../sessie';
import { json } from './basis';
import { kijkNa, wieSchema, wijzig } from './beheer';

// Welke controles er aan staan, en er een aanzetten met een ingangsdag (`/api/beheer/inrichting/controles`; R-078, ADR-0052). Alleen met de rol
// `beheerder`. De schema's volgen precies de vaste velden van de API (`CONTROLE_VELDEN` in
// apps/api/src/beheer/application/controles-beheren.ts). `strict`: komt er in de API een veld bij, dan faalt het scherm hardop, en niet stil.

export const controleSchema = z.enum(['toets', 'andere-vaststeller', 'alleen-voor-jezelf']);
export type Controle = z.infer<typeof controleSchema>;

export const controlesSchema = z
  .object({
    controles: z.array(
      z
        .object({
          controle: controleSchema,
          /** Of de controle vandaag aan staat. */
          aan: z.boolean(),
          /** Wat er nog ingaat, de vroegste eerst. */
          gepland: z.array(z.object({ ingangsdag: z.string(), aan: z.boolean() }).strict()),
          /** De laatste vastlegging; een wijziging stuurt haar mee. */
          versie: z.number(),
          /** De laatste eerst. */
          wijzigingen: z.array(
            z
              .object({
                /** null bij wat er al stond toen het platform dit ging bijhouden. */
                tijdstip: z.string().nullable(),
                /** Wie het deed, of null als het buiten de werkplek om gebeurde of er al stond. */
                door: wieSchema.nullable(),
                soort: z.enum(['beginstand', 'vastgelegd', 'ingetrokken']),
                /** null bij wat is ingetrokken. */
                aan: z.boolean().nullable(),
                ingangsdag: z.string(),
              })
              .strict(),
          ),
          meer: z.boolean(),
        })
        .strict(),
    ),
  })
  .strict();
export type Controles = z.infer<typeof controlesSchema>;
export type Controlestand = Controles['controles'][number];

export const controlegevolgenSchema = z.object({ vervalt: z.number() }).strict();
/** Hoeveel aangeboden besluiten er op de ingangsdag hoogstens vervallen. */
export type Controlegevolgen = z.infer<typeof controlegevolgenSchema>;

const PAD = '/api/beheer/inrichting/controles';

/** Alle controles, met wat er gepland staat en wat er veranderde; per controle twee auditregels, waarvan een voor de geschiedenis. */
export async function haalControles(): Promise<Controles> {
  return json(await haal(PAD), controlesSchema);
}

/** Wat er vervalt als deze controle aangaat. De API legt niets vast, en weigert al wat niet kan. */
export const kijkControleNa = (controle: Controle, ingangsdag: string) =>
  kijkNa(`${PAD}/${controle}/gevolgen`, { ingangsdag }, controlegevolgenSchema);

export const zetControleAan = (controle: Controle, ingangsdag: string, versie: number) =>
  wijzig('POST', `${PAD}/${controle}/aanzetten`, { ingangsdag, versie });
