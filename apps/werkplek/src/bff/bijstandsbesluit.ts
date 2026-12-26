import { z } from 'zod';
import { json } from './basis';
import { type Handeling, stuurHandeling } from './handeling';
import { BESLUITSTANDEN, bijstandsaanvraagPad, centenSchema } from './inkomen';
import { haal } from '../sessie';

// Het besluit over bijzondere bijstand voorbereiden en versturen (R-068 van inkomen, ADR-0047). De schema's volgen precies de vaste velden van de API
// (`BESLUIT_VOORBEREIDEN_VELDEN` en `BESLUITTEKST_VELDEN` in apps/api/src/inkomen/). Alle bedragen zijn hele centen. Soort, bedrag en de brief komen uit
// de API: de werkplek schrijft en rekent niets.

// De vaste waarden zijn die van de API; `inkomen.test.ts` legt ze ernaast (ADR-0028).
export const AFWIJZINGSGRONDEN = [
  'kosten',
  'noodzaak',
  'omstandigheden',
  'te laat',
  'draagkracht',
  'drempelbedrag',
] as const;
export const BESLUITDELEN = ['motivering', 'keuze over het drempelbedrag'] as const;
export const VOORSTELREDENEN = ['beoordeling niet klaar', 'berekening nodig', 'berekening verouderd'] as const;
export const BEKENDMAKINGSKANALEN = ['portaal', 'post'] as const;
/** De grenzen van de API, hier alleen voor de uitleg; de API toetst. */
export const MAX_MOTIVERING = 10_000;
export const MAX_AFWIJKREDEN = 2_000;

const toekenning = { soort: z.literal('toekenning'), bedrag: centenSchema };
const afwijzing = { soort: z.literal('afwijzing'), grond: z.enum(AFWIJZINGSGRONDEN) };
const ruimte = {
  /** De consulent kiest of de gemeente om het drempelbedrag weigert (R-066). */
  drempelkeuze: z.boolean(),
  /** Het hoogste bedrag waarmee de consulent van het beleid kan afwijken; null als dat hier niet kan. */
  afwijkenTot: centenSchema.nullable(),
};
const voorstelSchema = z.discriminatedUnion('soort', [
  z.object({ soort: z.literal('geen'), reden: z.enum(VOORSTELREDENEN) }).strict(),
  z.object({ ...toekenning, ...ruimte }).strict(),
  z.object({ ...afwijzing, ...ruimte }).strict(),
]);

const tekst = {
  sjabloonversie: z.string(),
  aanvraagdatum: z.string(),
  kern: z.discriminatedUnion('soort', [z.object(toekenning).strict(), z.object(afwijzing).strict()]),
  besluit: z.string(),
  motivering: z.string(),
  afwijking: z.string().nullable(),
  berekening: z.array(z.object({ stap: z.string(), uitkomst: z.string() }).strict()),
  uitleg: z.array(z.string()),
  wettelijkVoorschrift: z.string(),
  rechtsmiddelen: z.string(),
  /** Null zolang de gemeente de ondertekening niet heeft ingesteld. */
  namens: z.string().nullable(),
  mandaatbesluit: z.string().nullable(),
};
/** De brief zoals ze wordt. */
export const besluittekstSchema = z.object(tekst).strict();
/** De brief zoals ze is vastgesteld; ze verandert nooit meer. */
const vastgesteldSchema = z.object({ ...tekst, kenmerk: z.string(), dagtekening: z.string() }).strict();

export const bijstandsbesluitSchema = z
  .object({
    aanvraag: z.string(),
    zaaknummer: z.string(),
    /** De naam van de inwoner, voor de brief. */
    aan: z.string(),
    stand: z.enum(BESLUITSTANDEN),
    /** 0 als er nog niets is opgeslagen. */
    versie: z.number().int().nonnegative(),
    opgeslagenOp: z.string().nullable(),
    motivering: z.string(),
    /** Null als er niets te kiezen is, of de consulent nog niet koos. */
    weigertOmDrempel: z.boolean().nullable(),
    afwijking: z.object({ bedrag: centenSchema, reden: z.string() }).strict().nullable(),
    voorstel: voorstelSchema,
    /** Waar het voorstel op rust; gaat bij het opslaan ongewijzigd terug. */
    rustOp: z
      .object({
        beoordeling: z.number().int().nonnegative(),
        berekening: z.number().int().positive().nullable(),
        feit: z.number().int().nonnegative(),
      })
      .strict(),
    /** Na het opslaan veranderde er iets waar het concept op rust. */
    veranderd: z.boolean(),
    /** Dat komt door een ander besluit over deze inwoner: dit is er nog van de draagkracht over. */
    draagkrachtNu: centenSchema.nullable(),
    /** Het concept was aangeboden, en daarna wijzigde de gemeente wie er ondertekent. */
    inrichtingVeranderd: z.boolean(),
    /** Zonder functie en mandaatbesluit kan aanbieden niet. */
    ingesteld: z.boolean(),
    ontbreekt: z.array(z.enum(BESLUITDELEN)),
    /** De inwoner krijgt misschien eerst gelegenheid te reageren (R-063). */
    eerstLatenReageren: z.boolean(),
    teruggestuurd: z.object({ reden: z.string(), op: z.string() }).strict().nullable(),
    tekst: z.union([vastgesteldSchema, besluittekstSchema]).nullable(),
    bekendmaking: z
      .object({ kanaal: z.enum(BEKENDMAKINGSKANALEN), bekendgemaaktOp: z.string(), bezwaarTot: z.string() })
      .strict()
      .nullable(),
  })
  .strict();

export type Bijstandsbesluit = z.infer<typeof bijstandsbesluitSchema>;
export type Besluitvoorstel = Bijstandsbesluit['voorstel'];
export type Bijstandsbesluittekst = NonNullable<Bijstandsbesluit['tekst']>;
export type Afwijzingsgrond = (typeof AFWIJZINGSGRONDEN)[number];

const pad = (aanvraag: string) => `${bijstandsaanvraagPad(aanvraag)}/besluit`;

/** Het voorstel, het concept en de brief; undefined als de aanvraag niet bestaat of niet aan jou is toegewezen (404). */
export async function haalBijstandsbesluit(aanvraag: string): Promise<Bijstandsbesluit | undefined> {
  const antwoord = await haal(pad(aanvraag));
  return antwoord.status === 404 ? undefined : json(antwoord, bijstandsbesluitSchema);
}

/** Een nieuwe versie, en met `aanbieden` meteen ter vaststelling. `gezien` is het besluit dat op het scherm staat. */
export const slaBijstandsbesluitOp = (
  gezien: Pick<Bijstandsbesluit, 'aanvraag' | 'versie' | 'rustOp'>,
  keuzes: Pick<Bijstandsbesluit, 'motivering' | 'weigertOmDrempel' | 'afwijking'>,
  aanbieden: boolean,
): Promise<Handeling<Bijstandsbesluit>> =>
  stuurHandeling(
    'PUT',
    pad(gezien.aanvraag),
    { versie: gezien.versie, rustOp: gezien.rustOp, ...keuzes, aanbieden },
    bijstandsbesluitSchema,
  );

/** De dag waarop de brief op de post ging. Daarmee is het besluit bekendgemaakt; dit kan één keer. */
export const legBijstandsverzendingVast = (aanvraag: string, dag: string): Promise<Handeling<Bijstandsbesluit>> =>
  stuurHandeling('POST', `${pad(aanvraag)}/verzending`, { dag }, bijstandsbesluitSchema);
