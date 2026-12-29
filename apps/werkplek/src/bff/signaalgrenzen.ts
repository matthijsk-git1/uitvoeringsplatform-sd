import { z } from 'zod';
import { haal } from '../sessie';
import { json } from './basis';
import { kijkNa, wieSchema, wijzig } from './beheer';

// Vanaf hoeveel dagen een termijn op `let op` staat, met een ingangsdag (`/api/beheer/inrichting/signaalgrenzen`; R-077, ADR-0052). Alleen met de rol
// `beheerder`. De schema's volgen precies de vaste velden van de API (`SIGNAALGRENS_VELDEN` in
// apps/api/src/beheer/application/signaalgrenzen-beheren.ts). `strict`: komt er in de API een veld bij, dan faalt het scherm hardop, en niet stil.

export const termijnSchema = z.enum(['wmo-onderzoek', 'wmo-beslissen', 'jeugd-beslissen', 'inkomen-beslissen']);
export type Termijn = z.infer<typeof termijnSchema>;

export const signaalgrenzenSchema = z
  .object({
    /** Alleen van de domeinen die de gemeente gebruikt. */
    signaalgrenzen: z.array(
      z
        .object({
          termijn: termijnSchema,
          /** Vanaf hoeveel dagen de termijn vandaag op `let op` staat. */
          nu: z.number(),
          /** Wat er nog ingaat, de vroegste eerst. */
          gepland: z.array(z.object({ ingangsdag: z.string(), dagen: z.number() }).strict()),
          /** De laatste vastlegging; een wijziging stuurt haar mee. */
          versie: z.number(),
          laagste: z.number(),
          hoogste: z.number(),
          /** De laatste eerst. */
          wijzigingen: z.array(
            z
              .object({
                tijdstip: z.string(),
                /** Wie het deed, of null als het buiten de werkplek om gebeurde. */
                door: wieSchema.nullable(),
                soort: z.enum(['vastgelegd', 'ingetrokken']),
                /** null bij wat is ingetrokken. */
                dagen: z.number().nullable(),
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
export type Signaalgrenzen = z.infer<typeof signaalgrenzenSchema>;
export type Signaalgrens = Signaalgrenzen['signaalgrenzen'][number];
export type Grenswijziging = Signaalgrens['wijzigingen'][number];

export const signaalgevolgenSchema = z
  .object({ lopend: z.number(), letOpNu: z.number(), letOpStraks: z.number() })
  .strict();
/** Aantallen van vandaag: hoeveel zaken er lopen, en hoeveel daarvan op `let op` staan, met de grens van nu en met de nieuwe. */
export type Signaalgevolgen = z.infer<typeof signaalgevolgenSchema>;

export interface Grenswens {
  dagen: number;
  /** JJJJ-MM-DD, vandaag of later. */
  ingangsdag: string;
}

const PAD = '/api/beheer/inrichting/signaalgrenzen';

/** Alle grenzen, met wat er gepland staat en wat er veranderde; per grens twee auditregels, waarvan een voor de geschiedenis. */
export async function haalSignaalgrenzen(): Promise<Signaalgrenzen> {
  return json(await haal(PAD), signaalgrenzenSchema);
}

/** Hoeveel zaken er met deze grens op `let op` zouden staan. De API legt niets vast, en weigert al wat niet kan. */
export const kijkGrensNa = (termijn: Termijn, wens: Grenswens) =>
  kijkNa(`${PAD}/${termijn}/gevolgen`, wens, signaalgevolgenSchema);

export const kiesGrens = (termijn: Termijn, wens: Grenswens, versie: number) =>
  wijzig('POST', `${PAD}/${termijn}`, { ...wens, versie });
/** Haalt weg wat er op deze dag zou ingaan. */
export const trekGrensIn = (termijn: Termijn, ingangsdag: string, versie: number) =>
  wijzig('POST', `${PAD}/${termijn}/intrekken`, { ingangsdag, versie });
