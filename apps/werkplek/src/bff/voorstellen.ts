import { z } from 'zod';
import { haal } from '../sessie';
import { json } from './basis';
import { wieSchema, wijzig } from './beheer';

// Voorstellen van een beheerder, en wat de goedkeurder ermee doet (`/api/beheer/voorstellen`; R-079, ADR-0052). De schema's volgen precies de vaste velden
// van de API (`VOORSTELVELDEN` en `BEOORDEELVELDEN` in apps/api/src/beheer/application/). `strict`: komt er in de API een veld bij, dan faalt het scherm
// hardop, en niet stil.

export const controleSchema = z.enum(['toets', 'andere-vaststeller', 'alleen-voor-jezelf']);
export type Controle = z.infer<typeof controleSchema>;

/** Een stand die nog ingaat. */
export const geplandSchema = z.object({ ingangsdag: z.string(), aan: z.boolean() }).strict();

export const voorstelSchema = z
  .object({
    nummer: z.number(),
    controle: controleSchema,
    /** Uitzetten vanaf een dag, of een dag intrekken waarop de controle weer aan zou gaan. */
    soort: z.enum(['uitzetten', 'intrekken']),
    ingangsdag: z.string(),
    waarom: z.string(),
    door: wieSchema,
    tijdstip: z.string(),
    /** `verlopen`: de ingangsdag is voorbij; `achterhaald`: de controle is intussen gewijzigd. */
    status: z.enum(['open', 'goedgekeurd', 'afgewezen', 'ingetrokken', 'verlopen', 'achterhaald']),
    /** Wie het goedkeurde, afwees of introk; de reden alleen bij afwijzen. */
    afgehandeld: z.object({ tijdstip: z.string(), door: wieSchema, reden: z.string().nullable() }).strict().nullable(),
  })
  .strict();
export type Voorstel = z.infer<typeof voorstelSchema>;
export type Voorstelwens = Pick<Voorstel, 'soort' | 'ingangsdag'>;

export const voorstelgevolgenSchema = z
  .object({
    /** Hoeveel aangeboden besluiten er op de ingangsdag hoogstens vervallen. */
    vervalt: z.number(),
    /** Of één persoon dan een besluit van de Wmo in zijn eentje voorbereidt en vaststelt. */
    eenPersoon: z.boolean(),
    /** De eerste dag waarop de controle weer aan staat, of null als die er niet is. */
    weerAan: z.string().nullable(),
  })
  .strict();
export type Voorstelgevolgen = z.infer<typeof voorstelgevolgenSchema>;

export const voorstellenSchema = z
  .object({
    /** Wat op een oordeel wacht, wat het eerst ingaat bovenaan. */
    open: z.array(
      voorstelSchema
        .extend({
          /** Of de controle vandaag aan staat, en wat er nu gepland staat. */
          aan: z.boolean(),
          gepland: z.array(geplandSchema),
          gevolgen: voorstelgevolgenSchema,
          /** Of je dit zelf voorstelde: dan beoordeelt een ander het. */
          eigen: z.boolean(),
        })
        .strict(),
    ),
    /** Wat is afgehandeld of vanzelf verviel, het nieuwste eerst. */
    eerder: z.array(voorstelSchema),
    meer: z.boolean(),
  })
  .strict();
export type Voorstellen = z.infer<typeof voorstellenSchema>;

const PAD = '/api/beheer/voorstellen';

/** De voorstellen, met een auditregel voor de lijst en een per open voorstel. */
export async function haalVoorstellen(): Promise<Voorstellen> {
  return json(await haal(PAD), voorstellenSchema);
}

export const keurGoed = (nummer: number) => wijzig('POST', `${PAD}/${nummer}/goedkeuren`, {});
export const wijsAf = (nummer: number, reden: string) => wijzig('POST', `${PAD}/${nummer}/afwijzen`, { reden });
