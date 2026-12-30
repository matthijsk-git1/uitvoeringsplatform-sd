import { z } from 'zod';
import { haal } from '../sessie';
import { json } from './basis';
import { wieSchema, wijzig } from './beheer';

// Voorstellen van een beheerder, en wat de goedkeurder ermee doet (`/api/beheer/voorstellen`; R-079 en R-080, ADR-0052). De schema's volgen precies de vaste velden
// van de API (`VOORSTELVELDEN` en `BEOORDEELVELDEN` in apps/api/src/beheer/application/). `strict`: komt er in de API een veld bij, dan faalt het scherm
// hardop, en niet stil.

export const controleSchema = z.enum(['toets', 'andere-vaststeller', 'alleen-voor-jezelf']);
export type Controle = z.infer<typeof controleSchema>;

/** Een stand die nog ingaat. */
export const geplandSchema = z.object({ ingangsdag: z.string(), aan: z.boolean() }).strict();

const beleidsvelden = {
  /** In honderdste procenten, zoals de percentages hieronder (ADR-0048). */
  vrijgesteldPercentage: z.number(),
  draagkrachtpercentage: z.number(),
  /** In maanden. */
  draagkrachtperiode: z.number(),
  drempelbedragToepassen: z.boolean(),
  /** In centen; null: het landelijke bedrag telt. */
  eigenDrempelbedrag: z.number().nullable(),
  /** In maanden; null: er is geen termijn. */
  aanvraagtermijn: z.number().nullable(),
};
/** Het beleid voor bijzondere bijstand dat nu geldt; per waarde kan er een andere bron zijn. */
export const geldendBeleidSchema = z.object({ ...beleidsvelden, bronnen: z.array(z.string()) }).strict();
export type GeldendBeleid = z.infer<typeof geldendBeleidSchema>;

const beleidswensSchema = z
  .object({ ...beleidsvelden, bron: z.string(), ingangsdag: z.string(), laatsteDag: z.string() })
  .strict();
/** Nieuw beleid, als één geheel (R-080). */
export type Beleidswens = z.infer<typeof beleidswensSchema>;

export const beleidsgevolgenSchema = z
  .object({
    /** Wat er zonder het voorstel op de ingangsdag geldt; null: er is dan geen beleid. */
    nu: geldendBeleidSchema.nullable(),
    /** Wat er na de laatste dag geldt. */
    daarna: z.object({ vanaf: z.string(), beleid: geldendBeleidSchema.nullable() }).strict(),
  })
  .strict();
export type Beleidsgevolgen = z.infer<typeof beleidsgevolgenSchema>;

/** Wat elk voorstel heeft, waar het ook over gaat. */
const kop = z
  .object({
    nummer: z.number(),
    ingangsdag: z.string(),
    waarom: z.string(),
    door: wieSchema,
    tijdstip: z.string(),
    /** `verlopen`: de ingangsdag is voorbij; `achterhaald`: de controle of het beleid is intussen gewijzigd. */
    status: z.enum(['open', 'goedgekeurd', 'afgewezen', 'ingetrokken', 'verlopen', 'achterhaald']),
    /** Wie het goedkeurde, afwees of introk; de reden alleen bij afwijzen. */
    afgehandeld: z.object({ tijdstip: z.string(), door: wieSchema, reden: z.string().nullable() }).strict().nullable(),
  })
  .strict();
export type Voorstelkop = z.infer<typeof kop>;

export const controlevoorstelSchema = kop
  .extend({
    controle: controleSchema,
    /** Uitzetten vanaf een dag, of een dag intrekken waarop de controle weer aan zou gaan. */
    soort: z.enum(['uitzetten', 'intrekken']),
  })
  .strict();
export type Controlevoorstel = z.infer<typeof controlevoorstelSchema>;
export type Voorstelwens = Pick<Controlevoorstel, 'soort' | 'ingangsdag'>;

export const beleidsvoorstelSchema = kop.extend({ soort: z.literal('beleid'), beleid: beleidswensSchema }).strict();
export type Beleidsvoorstel = z.infer<typeof beleidsvoorstelSchema>;

const voorstelSchema = z.discriminatedUnion('soort', [controlevoorstelSchema, beleidsvoorstelSchema]);
export type Voorstel = z.infer<typeof voorstelSchema>;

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

/** Of je dit zelf voorstelde: dan beoordeelt een ander het. */
const eigen = z.boolean();
const teBeoordelenSchema = z.discriminatedUnion('soort', [
  controlevoorstelSchema
    .extend({
      /** Of de controle vandaag aan staat, en wat er nu gepland staat. */
      aan: z.boolean(),
      gepland: z.array(geplandSchema),
      gevolgen: voorstelgevolgenSchema,
      eigen,
    })
    .strict(),
  beleidsvoorstelSchema.extend({ gevolgen: beleidsgevolgenSchema, eigen }).strict(),
]);
export type TeBeoordelen = z.infer<typeof teBeoordelenSchema>;

export const voorstellenSchema = z
  .object({
    /** Wat op een oordeel wacht, wat het eerst ingaat bovenaan. */
    open: z.array(teBeoordelenSchema),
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
