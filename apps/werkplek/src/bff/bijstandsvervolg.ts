import { z } from 'zod';
import { TOEVOEGINGSOORTEN } from './bijstandsbeoordeling';
import { centenSchema } from './inkomen';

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
