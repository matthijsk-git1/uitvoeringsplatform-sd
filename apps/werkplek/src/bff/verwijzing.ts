import { z } from 'zod';

// Wat er alleen bij een aanvraag voor jeugdhulp staat die met een verwijzing van een arts begon (R-110 tot en met R-114 van jeugd, ADR-0058). Los van
// `./jeugd.ts`, zodat de zaak, de toets en het besluit dezelfde schema's gebruiken. `strict`, zoals overal: komt er in de API een veld bij, dan faalt
// het scherm hardop. De vaste waarden zijn die van de API; `jeugdeisen.test.ts` legt ze ernaast (ADR-0028).

/** Hoe de zaak begon (R-111). */
export const JEUGDWEGEN = ['portaal', 'verwijzing'] as const;
export const jeugdwegSchema = z.enum(JEUGDWEGEN);

export const VERWIJZERTYPES = [
  'gemeente',
  'huisarts',
  'jeugdarts',
  'gecertificeerde instelling',
  'medisch specialist',
  'geen verwijzer',
  'rechter of justitie',
] as const;
export const verwijzertypeSchema = z.enum(VERWIJZERTYPES);

/** De drie vragen van de toets (R-113). */
export const TOETSVRAGEN = ['toets woonplaats', 'toets verwijzing', 'toets contract'] as const;
export const toetsvragenSchema = z.array(z.enum(TOETSVRAGEN));

export const REDENEN_VERWIJZINGSTOETS = ['geen geldige verwijzing', 'past niet binnen het contract'] as const;
export const toetsHoudtTegenSchema = z.enum(REDENEN_VERWIJZINGSTOETS).nullable();

export const REDENEN_GEZAG = [
  'gezag niet vastgesteld',
  'gezagsbron niet bereikbaar',
  'blokkade bij een ouder',
] as const;
export const gezagHoudtTegenSchema = z.enum(REDENEN_GEZAG).nullable();

export const REDENEN_BUITEN_DEZE_RONDE = ['andere verwijzer', 'kind twaalf of ouder'] as const;
export const buitenDezeRondeSchema = z.enum(REDENEN_BUITEN_DEZE_RONDE).nullable();

export const GEZAGSVASTSTELLINGEN = ['vastgesteld', 'niet vastgesteld', 'bron niet bereikbaar'] as const;
export const gezagsvaststellingSchema = z.enum(GEZAGSVASTSTELLINGEN);

/** Wat de aanbieder vroeg. Wat hij niet noemde, is null. */
export const gevraagdSchema = z
  .object({
    referentie: z.string(),
    categorie: z.string().nullable(),
    code: z.string().nullable(),
    ingangsdatum: z.string(),
    einddatum: z.string().nullable(),
    omvang: z.object({ volume: z.number(), eenheid: z.string(), frequentie: z.string() }).strict().nullable(),
    /** In euro's. */
    budget: z.number().nullable(),
  })
  .strict();

/** De ouders met gezag volgens het laatste antwoord van de bron (R-114). */
export const gezagsdragersSchema = z.array(
  z
    .object({
      id: z.string(),
      naam: z.string(),
      geblokkeerd: z.boolean(),
      /** Wanneer de brief aan deze ouder het laatst is geopend, of null. */
      briefGeopendOp: z.string().nullable(),
    })
    .strict(),
);

/** `VERWIJZING_VELDEN` in de API. */
export const verwijzingSchema = z
  .object({
    aanbieder: z.string(),
    verwijzer: z
      .object({ type: verwijzertypeSchema, naam: z.string().nullable(), code: z.string().nullable() })
      .strict(),
    gevraagd: gevraagdSchema,
    commentaar: z.string().nullable(),
    gezagsdragerBekend: z.boolean().nullable(),
    buitenDezeRonde: buitenDezeRondeSchema,
    onbeantwoord: toetsvragenSchema,
    toetsHoudtTegen: toetsHoudtTegenSchema,
    gezag: z.object({ uitkomst: gezagsvaststellingSchema, op: z.string() }).strict().nullable(),
    gezagHoudtTegen: gezagHoudtTegenSchema,
    gezagsdragers: gezagsdragersSchema,
  })
  .strict();

/** De antwoorden van de consulent (R-113); null zolang een vraag open is. */
export const toetsSchema = z
  .object({
    verwijzing: z.boolean().nullable(),
    verwijzingToelichting: z.string().nullable(),
    contract: z.boolean().nullable(),
    contractToelichting: z.string().nullable(),
    woonplaatsToelichting: z.string().nullable(),
  })
  .strict();

export type Verwijzing = z.infer<typeof verwijzingSchema>;
export type Gevraagd = z.infer<typeof gevraagdSchema>;
export type Verwijzertype = (typeof VERWIJZERTYPES)[number];
export type Gezagsdrager = Verwijzing['gezagsdragers'][number];
export type Toets = z.infer<typeof toetsSchema>;
export type Toetsvraag = (typeof TOETSVRAGEN)[number];
