import { z } from 'zod';
import { haal } from '../sessie';
import { json } from './basis';
import { type Raadsbesluit, TOEVOEGINGSOORTEN } from './bijstandsbeoordeling';
import { type Handeling, stuurHandeling } from './handeling';
import { bijstandsaanvraagPad, bijstandszaakkopSchema, centenSchema } from './inkomen';

// Wat er na een toekenning bekend werd, en hoeveel er hoogstens terug te vorderen is (R-070 van inkomen, ADR-0047). De schema's volgen `Vervolg` en
// `Vervolgfeit` van de API. Alle bedragen zijn hele centen; de werkplek rekent niets.

// De vaste waarden zijn die van de API; `inkomen.test.ts` legt ze ernaast (ADR-0028).
export const TERUGBETALERS = ['Raad', 'advocaat'] as const;
export const INTREKKINGSREDENEN = [
  'geldelijk resultaat van de zaak',
  'onjuiste gegevens',
  'eigen bijdrage niet betaald',
  'ander inkomen in het peiljaar',
] as const;
export const VERVOLGTAAKSOORTEN = [
  'terugvordering beoordelen',
  'teruggave nagaan',
  'eigen bijdrage hoger',
  'toevoeging ingetrokken',
  'terugvordering te hoog',
] as const;
/** De grens van de API, hier alleen voor de uitleg; de API toetst. */
export const MAX_STUK = 500;

export const vervolgSchema = z
  .object({
    toegekend: centenSchema,
    eigenBijdrageToen: centenSchema,
    eigenBijdrageNu: centenSchema,
    bijstandNu: centenSchema,
    verschil: centenSchema,
    teruggekregen: centenSchema,
    /** Waar eerdere besluiten al over gingen, ook als de gemeente er deels van afzag. */
    eerderBesloten: centenSchema,
    /** Het meeste dat nu terug te vorderen is. */
    hoogstens: centenSchema,
    draagkrachtVrij: centenSchema,
  })
  .strict();

const vastgelegd = {
  volgnummer: z.number().int(),
  geldtVanaf: z.string(),
  bekendOp: z.string(),
  vervangt: z.number().int().nullable(),
  herkomst: z.enum(['inwoner', 'medewerker']),
  vastgelegdOp: z.string(),
  /** Een later feit corrigeerde dit. */
  gecorrigeerd: z.boolean(),
  afgehandeld: z.object({ toelichting: z.string(), tijdstip: z.string() }).strict().nullable(),
};
export const vervolgfeitSchema = z.discriminatedUnion('soort', [
  z
    .object({
      ...vastgelegd,
      soort: z.literal('eigen bijdrage'),
      bedrag: centenSchema,
      raadsbesluit: z
        .object({
          datum: z.string(),
          kenmerk: z.string(),
          soort: z.enum(TOEVOEGINGSOORTEN),
          verlaging: z.boolean(),
          ontvangenDoorAdvocaat: z.string().nullable(),
        })
        .strict()
        .nullable(),
    })
    .strict(),
  z
    .object({
      ...vastgelegd,
      soort: z.literal('teruggave'),
      bedrag: centenSchema,
      betaaldDoor: z.enum(TERUGBETALERS),
      stuk: z.string(),
      raadsbesluit: z.null(),
    })
    .strict(),
  z
    .object({
      ...vastgelegd,
      soort: z.literal('toevoeging ingetrokken'),
      reden: z.enum(INTREKKINGSREDENEN),
      raadsbesluit: z.null(),
    })
    .strict(),
]);

export type Vervolg = z.infer<typeof vervolgSchema>;
export type Vervolgfeit = z.infer<typeof vervolgfeitSchema>;

/** Wat de consulent van de aanvraag ziet (`VERVOLG_VELDEN` in bijstand-vervolgen.ts). */
export const bijstandsvervolgSchema = z
  .object({
    zaakkop: bijstandszaakkopSchema,
    aanvraag: z.string(),
    zaaknummer: z.string(),
    /** Het laatste gegeven van de aanvraag; gaat bij het vastleggen ongewijzigd terug. */
    gezien: z.number().int().nonnegative(),
    /** Null zonder toekenning. */
    vervolg: vervolgSchema.nullable(),
    feiten: z.array(vervolgfeitSchema),
    taken: z.array(z.object({ soort: z.enum(VERVOLGTAAKSOORTEN), feit: z.number().int() }).strict()),
  })
  .strict();

export type Bijstandsvervolg = z.infer<typeof bijstandsvervolgSchema>;
export type Vervolgtaak = Bijstandsvervolg['taken'][number];

/** Wat de gemeente na het besluit hoorde. Bij een teruggave is `geldtVanaf` de dag waarop de inwoner het geld kreeg. */
export type NieuwVervolg =
  | {
      soort: 'besluit van de Raad';
      eigenBijdrage: number;
      besluit: Pick<Raadsbesluit, 'datum' | 'kenmerk' | 'soort' | 'verlaging'>;
    }
  | {
      soort: 'teruggave';
      bedrag: number;
      betaaldDoor: (typeof TERUGBETALERS)[number];
      stuk: string;
      geldtVanaf: string;
    }
  | { soort: 'toevoeging ingetrokken'; reden: (typeof INTREKKINGSREDENEN)[number]; geldtVanaf: string };

const pad = (aanvraag: string) => `${bijstandsaanvraagPad(aanvraag)}/vervolg`;

/** Undefined als de aanvraag niet bestaat of niet aan jou is toegewezen (404). */
export async function haalBijstandsvervolg(aanvraag: string): Promise<Bijstandsvervolg | undefined> {
  const antwoord = await haal(pad(aanvraag));
  return antwoord.status === 404 ? undefined : json(antwoord, bijstandsvervolgSchema);
}

/** `vervangt` wijst bij een verbetering het gegeven aan dat niet klopte. */
export const legVervolgfeitVast = (
  { aanvraag, gezien }: Bijstandsvervolg,
  feit: { bekendOp: string; vervangt: number | null; nieuw: NieuwVervolg },
): Promise<Handeling<Bijstandsvervolg>> =>
  stuurHandeling('POST', `${pad(aanvraag)}/feiten`, { gezien, ...feit }, bijstandsvervolgSchema);

/** Wat de consulent met een taak deed; dat verandert niet meer. */
export const handelVervolgAf = (
  aanvraag: string,
  feit: number,
  toelichting: string,
): Promise<Handeling<Bijstandsvervolg>> =>
  stuurHandeling('POST', `${pad(aanvraag)}/afhandeling`, { feit, toelichting }, bijstandsvervolgSchema);
