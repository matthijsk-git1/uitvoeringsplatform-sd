import { z } from 'zod';
import { haal } from '../sessie';
import { json } from './basis';
import { stuur, uitkomstVan, type Wijziging, wieSchema, wijzig } from './beheer';

// Welke aanbieder welke hulp levert (`/api/beheer/inrichting/aanbod`; R-075, ADR-0052). Alleen met de rol `beheerder`. De schema's volgen precies de
// vaste velden van de API (`AANBOD_VELDEN` in apps/api/src/beheer/application/aanbod-beheren.ts). `strict`: komt er in de API een veld bij, dan faalt
// het scherm hardop, en niet stil.

const product = {
  aanbieder: z.string(),
  categorie: z.string(),
  code: z.string(),
  laatsteDag: z.string().nullable(),
};
const productstand = {
  /** Wat er vandaag geldt; null als er nog niets geldt. */
  nu: z.object(product).strict().nullable(),
  /** Wat er nog ingaat, de vroegste eerst. */
  gepland: z.array(z.object({ ingangsdag: z.string(), ...product }).strict()),
};

export const aanbodSchema = z
  .object({
    aanbieders: z.array(
      z.object({ id: z.string(), naam: z.string(), agbCode: z.string(), laatsteDag: z.string().nullable() }).strict(),
    ),
    /** Van de Wmo; die van Jeugd zijn voor elke gemeente gelijk. */
    voorzieningen: z.array(
      z.object({ id: z.string(), naam: z.string(), aangevraagd: z.boolean(), ...productstand }).strict(),
    ),
    /** Per aanbieder; null als de gemeente het platform niet voor Jeugd gebruikt. */
    jeugdproducten: z.array(z.object({ aanbieder: z.string(), ...productstand }).strict()).nullable(),
    categorieen: z.array(z.object({ code: z.string(), naam: z.string() }).strict()),
    /** De laatste eerst. */
    wijzigingen: z.array(
      z
        .object({
          /** null bij wat er al stond toen het platform dit ging bijhouden. */
          tijdstip: z.string().nullable(),
          door: wieSchema.nullable(),
          soort: z.enum(['beginstand', 'toegevoegd', 'gewijzigd', 'ingetrokken', 'verwijderd']),
          onderdeel: z.enum(['aanbieder', 'voorziening', 'product', 'jeugdproduct']),
          voorziening: z.string().nullable(),
          aanbieder: z.string().nullable(),
          naam: z.string().nullable(),
          naamOud: z.string().nullable(),
          agbCode: z.string().nullable(),
          categorie: z.string().nullable(),
          code: z.string().nullable(),
          ingangsdag: z.string().nullable(),
          laatsteDag: z.string().nullable(),
          laatsteDagOud: z.string().nullable(),
        })
        .strict(),
    ),
    meer: z.boolean(),
  })
  .strict();

export type Aanbod = z.infer<typeof aanbodSchema>;
export type Aanbieder = Aanbod['aanbieders'][number];
export type Voorziening = Aanbod['voorzieningen'][number];
export type Jeugdproduct = NonNullable<Aanbod['jeugdproducten']>[number];
export type Aanbodregel = Aanbod['wijzigingen'][number];
export type Product = NonNullable<Voorziening['nu']>;

export const gevolgenSchema = z
  .object({
    /** Zoveel aangeboden besluiten gelden na de wijziging niet meer. */
    vervallen: z.number(),
    /** Zoveel aanvragen om deze voorzieningen hebben nog geen besluit; null als de wijziging niet over de Wmo gaat. */
    zonderBesluit: z.number().nullable(),
  })
  .strict();
export type Gevolgen = z.infer<typeof gevolgenSchema>;

/** Waar een product bij hoort: bij de Wmo een voorziening, bij Jeugd een aanbieder. */
export type Productvan = { domein: 'wmo'; voorziening: string } | { domein: 'jeugd'; aanbieder: string };

/** Elke dag als JJJJ-MM-DD, vandaag of later. */
export type Aanbodwijziging =
  | { soort: 'aanbieder toevoegen'; naam: string; agbCode: string }
  | { soort: 'aanbieder hernoemen'; aanbieder: string; naam: string }
  | { soort: 'laatste dag aanbieder'; aanbieder: string; laatsteDag: string | null }
  | {
      soort: 'voorziening toevoegen';
      naam: string;
      aanbieder: string;
      categorie: string;
      code: string;
      ingangsdag: string;
    }
  | { soort: 'voorziening hernoemen'; voorziening: string; naam: string }
  | {
      soort: 'product wijzigen';
      voorziening: string;
      aanbieder: string;
      categorie: string;
      code: string;
      ingangsdag: string;
    }
  | { soort: 'jeugdproduct wijzigen'; aanbieder: string; code: string; ingangsdag: string }
  | { soort: 'laatste dag product'; van: Productvan; laatsteDag: string | null }
  | { soort: 'geplande wijziging intrekken'; van: Productvan; ingangsdag: string };

const PAD = '/api/beheer/inrichting/aanbod';

/** Wat er nu geldt, wat er gepland staat en wat er veranderde; twee auditregels, waarvan een voor de geschiedenis. */
export async function haalAanbod(): Promise<Aanbod> {
  return json(await haal(PAD), aanbodSchema);
}

export const wijzigAanbod = (wijziging: Aanbodwijziging) => wijzig('POST', PAD, wijziging);

/** Wat de wijziging nu zou doen. De API legt niets vast, en weigert al wat niet kan. */
export async function kijkAanbodNa(
  wijziging: Aanbodwijziging,
): Promise<{ soort: 'gelukt'; gevolgen: Gevolgen } | Exclude<Wijziging, { soort: 'gelukt' }>> {
  try {
    const antwoord = await stuur('POST', `${PAD}/gevolgen`, wijziging);
    const uitkomst = await uitkomstVan(antwoord);
    if (uitkomst.soort === 'gelukt') return { soort: 'gelukt', gevolgen: await json(antwoord, gevolgenSchema) };
    return uitkomst.soort === 'onzeker' ? { soort: 'niet nagekeken' } : uitkomst;
  } catch {
    return { soort: 'niet nagekeken' };
  }
}
