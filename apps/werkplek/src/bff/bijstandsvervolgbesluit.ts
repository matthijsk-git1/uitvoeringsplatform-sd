import { z } from 'zod';
import { haal } from '../sessie';
import { json } from './basis';
import { afzien, bekendmakingSchema, besluittekstSchema, terugvordering, vastgesteldSchema } from './bijstandsbesluit';
import { vervolgSchema } from './bijstandsvervolg';
import { type Handeling, stuurHandeling } from './handeling';
import { BESLUITSTANDEN, bijstandsaanvraagPad, bijstandszaakkopSchema } from './inkomen';

// Het besluit na een toekenning: terugvorderen, of daarvan afzien (R-068 en R-070 van inkomen, ADR-0047), voor de consulent. Het schema volgt
// `VERVOLGBESLUIT_VELDEN` in vervolgbesluit-voorbereiden.ts. Alle bedragen zijn hele centen; de werkplek schrijft en rekent niets.

// De vaste waarden zijn die van de API; `inkomen.test.ts` legt ze ernaast (ADR-0028).
export const VERVOLGBELETTEN = [
  'geen toekenning',
  'vorig besluit nog niet bekendgemaakt',
  'betaling niet uitgevoerd',
  'niets terug te vorderen',
  'stuk nog niet beoordeeld',
] as const;

export const vervolgbesluitSchema = z
  .object({
    zaakkop: bijstandszaakkopSchema,
    aanvraag: z.string(),
    zaaknummer: z.string(),
    /** De naam van de inwoner, voor de brief. */
    aan: z.string(),
    /** Het nummer in de reeks bij de aanvraag; het eerste besluit is 1. */
    volgnummer: z.number().int().positive(),
    stand: z.enum(BESLUITSTANDEN),
    /** 0 als er nog niets is opgeslagen. */
    versie: z.number().int().nonnegative(),
    opgeslagenOp: z.string().nullable(),
    /** Waarom er nu geen besluit is voor te bereiden, of null. */
    belet: z.enum(VERVOLGBELETTEN).nullable(),
    vervolg: vervolgSchema.nullable(),
    kern: z.discriminatedUnion('soort', [z.object(terugvordering).strict(), z.object(afzien).strict()]).nullable(),
    motivering: z.string(),
    /** Het laatste gegeven; gaat bij het opslaan ongewijzigd terug. */
    feit: z.number().int().nonnegative(),
    veranderd: z.boolean(),
    inrichtingVeranderd: z.boolean(),
    ingesteld: z.boolean(),
    teruggestuurd: z.object({ reden: z.string(), op: z.string() }).strict().nullable(),
    tekst: z.union([vastgesteldSchema, besluittekstSchema]).nullable(),
    /** De eerdere besluiten na de toekenning, op volgorde. */
    eerder: z.array(
      z.object({ volgnummer: z.number().int(), tekst: vastgesteldSchema, bekendmaking: bekendmakingSchema }).strict(),
    ),
  })
  .strict();

export type Bijstandsvervolgbesluit = z.infer<typeof vervolgbesluitSchema>;

const pad = (aanvraag: string) => `${bijstandsaanvraagPad(aanvraag)}/vervolgbesluit`;

/** Undefined als de aanvraag niet bestaat of niet aan jou is toegewezen (404). */
export async function haalVervolgbesluit(aanvraag: string): Promise<Bijstandsvervolgbesluit | undefined> {
  const antwoord = await haal(pad(aanvraag));
  return antwoord.status === 404 ? undefined : json(antwoord, vervolgbesluitSchema);
}

/** Een nieuwe versie, en met `aanbieden` meteen ter vaststelling. `bedrag` is null als de gemeente niets terugvordert. */
export const slaVervolgbesluitOp = (
  { aanvraag, volgnummer, versie, feit }: Bijstandsvervolgbesluit,
  keuze: { bedrag: number | null; motivering: string },
  aanbieden: boolean,
): Promise<Handeling<Bijstandsvervolgbesluit>> =>
  stuurHandeling('PUT', pad(aanvraag), { volgnummer, versie, feit, ...keuze, aanbieden }, vervolgbesluitSchema);

/** De dag waarop de brief op de post ging. Daarmee is het besluit bekendgemaakt; dit kan één keer. */
export const legVervolgverzendingVast = (
  { aanvraag, volgnummer }: Bijstandsvervolgbesluit,
  dag: string,
): Promise<Handeling<Bijstandsvervolgbesluit>> =>
  stuurHandeling('POST', `${pad(aanvraag)}/verzending`, { volgnummer, dag }, vervolgbesluitSchema);

/** Een andere dag van verzending van een besluit dat al bekend is (V-I33). */
export const verbeterVervolgverzending = (
  aanvraag: string,
  volgnummer: number,
  nieuw: { dag: string; reden: string },
): Promise<Handeling<Bijstandsvervolgbesluit>> =>
  stuurHandeling('POST', `${pad(aanvraag)}/verzending/verbeteren`, { volgnummer, ...nieuw }, vervolgbesluitSchema);
