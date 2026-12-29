import { z } from 'zod';
import { haal } from '../sessie';
import { verdeelsoortSchema } from './verdeelsoort';
import { json } from './basis';
import { beheerTeamSchema } from './beheer';
import { termijnSchema } from './signaalgrenzen';

// Hoe de gemeente is ingericht (`GET /api/beheer/inrichting`; R-050, AUD-014). Alleen met de rol `beheerder`, en alleen om te lezen. De
// schema's volgen precies de vaste velden van de API (`INRICHTING_VELDEN` in apps/api/src/beheer/application/inrichting-bekijken.ts).
// `strict`: komt er in de API een veld bij, dan faalt het scherm hardop, en niet stil.

const domein = beheerTeamSchema.shape.domein;
const tekstOfNiets = z.string().nullable();
const tijdstip = z.string().nullable();

export const inrichtingSchema = z
  .object({
    /** null: de gemeente heeft nog geen instellingen. */
    instelling: z
      .object({
        toets: z.enum(['altijd', 'nooit']),
        voorbereiderMagVaststellen: z.boolean(),
        ondertekening: z.array(z.object({ domein, functie: tekstOfNiets, mandaatbesluit: tekstOfNiets }).strict()),
        meldenNamensAnder: z.boolean(),
        gemeentecode: tekstOfNiets,
      })
      .strict()
      .nullable(),
    voorzieningen: z.array(z.object({ domein, naam: z.string() }).strict()),
    producten: z.array(
      z
        .object({
          domein,
          voorziening: z.string(),
          aanbieder: z.string(),
          categorie: z.string(),
          code: z.string(),
          laatsteDag: z.string().nullable(),
        })
        .strict(),
    ),
    aanbieders: z.array(
      z.object({ naam: z.string(), agbCode: z.string(), laatsteDag: z.string().nullable() }).strict(),
    ),
    bewaartermijnen: z.array(
      z
        .object({
          domein,
          nummer: z.string(),
          omschrijving: z.string(),
          /** In jaren of in weken; het andere is null. Weken alleen bij Inkomen. */
          jaren: z.number().nullable(),
          weken: z.number().nullable(),
          grondslag: z.string(),
        })
        .strict(),
    ),
    /** De bedragen en percentages voor bijzondere bijstand die nu gelden of nog komen, elk een heel getal in zijn eenheid. */
    inkomensbedragen: z.array(
      z
        .object({
          naam: z.string(),
          niveau: z.enum(['landelijk', 'gemeente']),
          eenheid: z.enum(['centen', 'honderdste procent', 'maanden', 'ja of nee']),
          waarde: z.number(),
          geldtVan: z.string(),
          geldtTotEnMet: z.string(),
          bron: z.string(),
        })
        .strict(),
    ),
    /** Elk team van de Wmo, ook als het niet automatisch verdeelt (R-076). */
    verdeelregels: z.array(
      z
        .object({
          team: z.object({ id: z.string(), naam: z.string() }).strict(),
          soort: verdeelsoortSchema,
          /** null als er voor dit team nog niets is vastgelegd. */
          versie: z.number().nullable(),
          wijken: z.array(
            z
              .object({
                wijkcode: z.string(),
                consulent: z.object({ id: z.string(), naam: tekstOfNiets }).strict(),
              })
              .strict(),
          ),
        })
        .strict(),
    ),
    /** Vanaf hoeveel dagen een termijn vandaag op `let op` staat, van de domeinen die de gemeente gebruikt (R-077). */
    signaalgrenzen: z.array(z.object({ termijn: termijnSchema, dagen: z.number() }).strict()),
    /** Per onderdeel de laatste wijziging; null als er niets veranderde sinds het platform dat bijhoudt. */
    laatstGewijzigd: z
      .object({
        toets: tijdstip,
        ondertekening: tijdstip,
        melden: tijdstip,
        voorzieningen: tijdstip,
        producten: tijdstip,
        aanbieders: tijdstip,
        bewaartermijnen: tijdstip,
        inkomensbedragen: tijdstip,
        verdeelregels: tijdstip,
        signaalgrenzen: tijdstip,
      })
      .strict(),
  })
  .strict();

export type Inrichting = z.infer<typeof inrichtingSchema>;

/** De inrichting van de gemeente; een auditregel op de inrichting, en een op elk team met een verdeelregel op wijk. */
export async function haalInrichting(): Promise<Inrichting> {
  return json(await haal('/api/beheer/inrichting'), inrichtingSchema);
}
