import { z } from 'zod';
import { haal } from '../sessie';
import { json } from './basis';
import { kijkNa, wieSchema, wijzig } from './beheer';
import {
  type Controle,
  controleSchema,
  geplandSchema,
  type Voorstelwens,
  voorstelgevolgenSchema,
  controlevoorstelSchema,
} from './voorstellen';

// Welke controles er aan staan, er een aanzetten met een ingangsdag, en voorstellen er een uit te zetten (`/api/beheer/inrichting/controles`; R-078 en R-079, ADR-0052). Alleen met de rol
// `beheerder`. De schema's volgen precies de vaste velden van de API (`CONTROLE_VELDEN` in
// apps/api/src/beheer/application/controles-beheren.ts). `strict`: komt er in de API een veld bij, dan faalt het scherm hardop, en niet stil.

export const controlesSchema = z
  .object({
    controles: z.array(
      z
        .object({
          controle: controleSchema,
          /** Of de controle vandaag aan staat. */
          aan: z.boolean(),
          /** Wat er nog ingaat, de vroegste eerst. */
          gepland: z.array(
            geplandSchema
              .extend({
                /** Hoe dit weg kan: direct, met een voorstel, of null als er dan niets verandert (R-079). */
                intrekken: z.enum(['direct', 'voorstel']).nullable(),
              })
              .strict(),
          ),
          /** De laatste vastlegging; een wijziging stuurt haar mee. */
          versie: z.number(),
          /** Het laatste voorstel over deze controle, of null (R-079). */
          voorstel: controlevoorstelSchema.nullable(),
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
                /** Wie dit voorstelde en waarom, als een goedkeurder het goedkeurde; dan is `door` de goedkeurder. */
                voorstel: z.object({ door: wieSchema, waarom: z.string() }).strict().nullable(),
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

/** Een geplande "uit" weghalen: dan blijft de controle aan. Een geplande "aan" gaat met een voorstel. */
export const trekControleIn = (controle: Controle, ingangsdag: string, versie: number) =>
  wijzig('POST', `${PAD}/${controle}/intrekken`, { ingangsdag, versie });

/** Wat er gebeurt als een goedkeurder dit goedkeurt. De API legt niets vast, en weigert al wat niet kan. */
export const kijkVoorstelNa = (controle: Controle, wens: Voorstelwens) =>
  kijkNa(`${PAD}/${controle}/voorstellen/gevolgen`, wens, voorstelgevolgenSchema);

export const stelVoor = (controle: Controle, wens: Voorstelwens, waarom: string, versie: number) =>
  wijzig('POST', `${PAD}/${controle}/voorstellen`, { ...wens, waarom, versie });

/** Een open voorstel, ook dat van een collega. */
export const trekVoorstelIn = (nummer: number) => wijzig('POST', `/api/beheer/voorstellen/${nummer}/intrekken`, {});
