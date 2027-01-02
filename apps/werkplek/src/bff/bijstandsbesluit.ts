import { z } from 'zod';
import { json } from './basis';
import { antwoordenSchema, bijstandsberekeningSchema } from './bijstandsbeoordeling';
import { vervolgfeitSchema, vervolgSchema } from './bijstandsvervolg';
import { type Handeling, stuurHandeling } from './handeling';
import {
  BESLUITSTANDEN,
  bijstandsaanvraagPad,
  bijstandszaakkopSchema,
  bijstandszaakSchema,
  centenSchema,
  aanvulstukSchema,
} from './inkomen';
import { haal } from '../sessie';

// Het besluit over bijzondere bijstand voorbereiden, vaststellen en versturen (R-068 van inkomen, ADR-0047). De schema's volgen precies de vaste velden van
// de API (`BESLUIT_VOORBEREIDEN_VELDEN`, `BIJSTANDSBESLUIT_TER_VASTSTELLING_VELDEN` en `BESLUITTEKST_VELDEN` in apps/api/src/inkomen/). Alle bedragen zijn hele centen. Soort, bedrag en de brief komen uit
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
export const BESLUITDELEN = [
  'woonsituatie',
  'toestemming partner',
  'rekeningnummer',
  'motivering',
  'keuze over het drempelbedrag',
] as const;
export const VOORSTELREDENEN = ['beoordeling niet klaar', 'berekening nodig', 'berekening verouderd'] as const;
export const BEKENDMAKINGSKANALEN = ['portaal', 'post'] as const;
/** De grenzen van de API, hier alleen voor de uitleg; de API toetst. */
export const MAX_MOTIVERING = 10_000;
export const MAX_AFWIJKREDEN = 2_000;
export const MAX_TERUGSTUURREDEN = 2_000;

const toekenning = { soort: z.literal('toekenning'), bedrag: centenSchema };
const afwijzing = { soort: z.literal('afwijzing'), grond: z.enum(AFWIJZINGSGRONDEN) };
/** Gevraagde stukken kwamen niet: de gemeente beslist niet op de aanvraag zelf (R-063; Awb 4:5). */
const nietBehandelen = { soort: z.literal('niet behandelen'), stukken: z.array(aanvulstukSchema) };
/** Na de toekenning: terugvorderen, of daarvan afzien (R-070). `hoogstens` is het meeste dat terug te vorderen was. */
export const terugvordering = { soort: z.literal('terugvordering'), bedrag: centenSchema, hoogstens: centenSchema };
export const afzien = { soort: z.literal('afzien van terugvordering'), hoogstens: centenSchema };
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
  kern: z.discriminatedUnion('soort', [
    z.object(toekenning).strict(),
    z.object(afwijzing).strict(),
    z.object(nietBehandelen).strict(),
    z.object(terugvordering).strict(),
    z.object(afzien).strict(),
  ]),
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
export const vastgesteldSchema = z.object({ ...tekst, kenmerk: z.string(), dagtekening: z.string() }).strict();

export const bekendmakingSchema = z
  .object({
    kanaal: z.enum(BEKENDMAKINGSKANALEN),
    bekendgemaaktOp: z.string(),
    bezwaarTot: z.string(),
    /** De dagen van verzending die niet klopten, oudste eerst (V-I33); de dag erboven geldt. */
    eerder: z.array(
      z
        .object({ bekendgemaaktOp: z.string(), bezwaarTot: z.string(), verbeterdOp: z.string(), reden: z.string() })
        .strict(),
    ),
  })
  .strict();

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
    nietBehandelen: z.boolean(),
    /** Null als er niets te kiezen is, of de consulent nog niet koos. */
    weigertOmDrempel: z.boolean().nullable(),
    afwijking: z.object({ bedrag: centenSchema, reden: z.string() }).strict().nullable(),
    voorstel: voorstelSchema,
    /** Niet behandelen kan, want deze stukken kwamen niet; null als dat niet kan. */
    kanNietBehandelen: z
      .object({
        stukken: z.array(aanvulstukSchema),
        gevraagdOp: z.string(),
        uiterlijk: z.string(),
        /** De laatste dag om zo'n besluit bekend te maken. */
        bekendTotEnMet: z.string(),
      })
      .strict()
      .nullable(),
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
    bekendmaking: bekendmakingSchema.nullable(),
    zaakkop: bijstandszaakkopSchema,
  })
  .strict();

export type Bijstandsbekendmaking = z.infer<typeof bekendmakingSchema>;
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
  keuzes: Pick<Bijstandsbesluit, 'motivering' | 'nietBehandelen' | 'weigertOmDrempel' | 'afwijking'>,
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

/** Een andere dag van verzending, met waar die uit blijkt (V-I33). De eerste dag blijft zichtbaar. */
export const verbeterBijstandsverzending = (
  aanvraag: string,
  nieuw: { dag: string; reden: string },
): Promise<Handeling<Bijstandsbesluit>> =>
  stuurHandeling('POST', `${pad(aanvraag)}/verzending/verbeteren`, nieuw, bijstandsbesluitSchema);

/** Een besluit dat op vaststellen wacht: zonder inwoner en zonder bedrag. */
const inDeLijstSchema = bijstandszaakSchema.pick({ id: true, zaaknummer: true, datumVanOntvangst: true }).extend({
  /** Welk besluit in de reeks bij de aanvraag; vanaf 2 gaat het over terugvorderen (R-070). */
  volgnummer: z.number().int().positive(),
  /** Null bij een later besluit: daar loopt geen beslistermijn voor. */
  beslissing: bijstandszaakSchema.shape.beslissing.nullable(),
  /** Bij niet behandelen: de laatste dag om het besluit bekend te maken. Anders null. */
  bekendTotEnMet: z.string().nullable(),
});
export const bijstandsbesluitenSchema = z.array(inDeLijstSchema);

/** Wat de besluitvormer nodig heeft. Nooit een BSN of rekeningnummer. */
export const terVaststellingSchema = inDeLijstSchema
  .extend({
    /** De aangeboden versie; vaststellen kan alleen met wat de besluitvormer zag. */
    versie: z.number().int().positive(),
    inwoner: bijstandszaakSchema.shape.inwoner,
    tekst: besluittekstSchema,
    /** Null bij een later besluit. */
    beoordeling: antwoordenSchema.nullable(),
    /** Null als er niets te rekenen was, en bij een later besluit. */
    berekening: bijstandsberekeningSchema.nullable(),
    /** Alleen bij een later besluit: het verschil, en wat er na de toekenning bekend werd (R-070). */
    vervolg: vervolgSchema
      .extend({ feiten: z.array(vervolgfeitSchema) })
      .strict()
      .nullable(),
    documenten: bijstandszaakSchema.shape.documenten,
    eerstLatenReageren: z.boolean(),
    kanaal: z.enum(BEKENDMAKINGSKANALEN),
    /** Wie voorbereidde, besluit nooit zelf. */
    houdtTegen: z.literal('eigen zaak').nullable(),
  })
  .strict();

export const vastgesteldBesluitSchema = z
  .object({
    id: z.string(),
    kenmerk: z.string(),
    dagtekening: z.string(),
    /** Null als het besluit nog per post moet worden verstuurd. */
    bezwaarTot: z.string().nullable(),
  })
  .strict();
const teruggestuurdSchema = z.object({ id: z.string() }).strict();

export type Bijstandsbesluiten = z.infer<typeof bijstandsbesluitenSchema>;
export type BijstandsbesluitTerVaststelling = z.infer<typeof terVaststellingSchema>;
export type VastgesteldBijstandsbesluit = z.infer<typeof vastgesteldBesluitSchema>;

const besluitpad = (id: string) => `/api/inkomen/besluiten/${encodeURIComponent(id)}`;

/** Wat op vaststellen wacht; een auditregel per besluit met het doel `inkomensbesluit nemen`. */
export async function haalBijstandsbesluiten(): Promise<Bijstandsbesluiten> {
  return json(await haal('/api/inkomen/besluiten'), bijstandsbesluitenSchema);
}

/** Undefined als het besluit niet (meer) op vaststellen wacht (404). */
export async function haalBijstandsbesluitTerVaststelling(
  id: string,
): Promise<BijstandsbesluitTerVaststelling | undefined> {
  const antwoord = await haal(besluitpad(id));
  return antwoord.status === 404 ? undefined : json(antwoord, terVaststellingSchema);
}

/** Het adres van een stuk bij een aangeboden besluit; de API geeft het altijd als bijlage. */
export const besluitdocumentAdres = (id: string, document: string): string =>
  `${besluitpad(id)}/documenten/${encodeURIComponent(document)}`;

type Gezien = Pick<BijstandsbesluitTerVaststelling, 'id' | 'volgnummer' | 'versie'>;

/** `gezien` is het besluit dat op het scherm staat: een oud scherm beslist nooit over een later besluit. */
export const stelBijstandsbesluitVast = ({
  id,
  volgnummer,
  versie,
}: Gezien): Promise<Handeling<VastgesteldBijstandsbesluit>> =>
  stuurHandeling('POST', `${besluitpad(id)}/vaststellen`, { volgnummer, versie }, vastgesteldBesluitSchema);

/** De consulent leest de reden bij het besluit. */
export const stuurBijstandsbesluitTerug = (
  { id, volgnummer, versie }: Gezien,
  reden: string,
): Promise<Handeling<{ id: string }>> =>
  stuurHandeling('POST', `${besluitpad(id)}/terugsturen`, { volgnummer, versie, reden }, teruggestuurdSchema);
