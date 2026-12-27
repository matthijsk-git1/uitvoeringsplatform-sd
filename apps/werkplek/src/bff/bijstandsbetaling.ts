import { z } from 'zod';
import { haal } from '../sessie';
import { json } from './basis';
import { type Handeling, stuurHandeling } from './handeling';
import { centenSchema } from './inkomen';

// Bijzondere bijstand betalen (R-069 van inkomen, ADR-0049), voor de uitkeringsadministrateur. De schema's volgen precies de vaste velden van de API
// (`BETALING_VELDEN`, `BETALING_OM_NA_TE_GAAN_VELDEN` en `BETALING_OM_TE_KOPPELEN_VELDEN` in apps/api/src/inkomen/application/). Er staat niet in waarvoor
// een betaling is (IN-I4). Alle bedragen zijn hele centen.

// De vaste waarden zijn die van de API; `inkomen.test.ts` legt ze ernaast (ADR-0028).
export const SYSTEEMSTANDEN = ['aangenomen', 'uitgevoerd', 'geweigerd', 'teruggeboekt'] as const;
export const VERGELIJKUITKOMSTEN = ['gelijk', 'nieuwe stand', 'niet bekend', 'tegenspraak'] as const;
export const WEIGERREDENEN = ['rekeningnummer', 'kenmerk bekend', 'anders'] as const;
/** De grens van de API, hier alleen voor de uitleg; de API toetst. */
export const MAX_AFHANDELTOELICHTING = 2_000;

export const betaalstandSchema = z.enum([
  'klaargezet',
  'vrijgegeven',
  'onbekend',
  'buiten het systeem betaald',
  ...SYSTEEMSTANDEN,
]);

const wat = { kenmerk: z.string(), naam: z.string(), rekeningnummer: z.string(), bedrag: centenSchema };

export const betalingSchema = z
  .object({
    ...wat,
    /** Welk rekeningnummer dit is, voor het vrijgeven. */
    rekening: z.number().int(),
    stand: betaalstandSchema,
    weigerreden: z.enum(WEIGERREDENEN).nullable(),
    pogingen: z.number().int(),
    opnieuwVanaf: z.string().nullable(),
    uiterlijk: z.string().nullable(),
    dringend: z.boolean(),
    eerderBetaald: z.boolean(),
    afTeHandelen: z.boolean(),
    houdtTegen: z.literal('eigen zaak').nullable(),
  })
  .strict();
export const betalingenSchema = z.object({ staatStil: z.boolean(), betalingen: z.array(betalingSchema) }).strict();

/** Het zaaknummer en de datum van ontvangst van een aanvraag met hetzelfde rekeningnummer. */
const mogelijkSchema = z.object({ zaaknummer: z.string(), datumVanOntvangst: z.string() }).strict();
export const betaalstopSchema = z
  .object({
    stil: z
      .object({
        stop: z.string(),
        begonnenOp: z.string(),
        /** Het laatste moment dat de back-up kent, of null. */
        sinds: z.string().nullable(),
        wachtOp: z
          .enum(['betalingen niet bekend', 'betalingen nog koppelen', 'nog niet vergeleken', 'betalingen nog nagaan'])
          .nullable(),
        betalingen: z.array(
          z
            .object({
              ...wat,
              stand: betaalstandSchema,
              vergelijking: z.enum(VERGELIJKUITKOMSTEN).nullable(),
              zonderBesluit: z.boolean(),
              nagegaan: z.boolean(),
            })
            .strict(),
        ),
        gevonden: z.array(
          z
            .object({
              ...wat,
              ontvangenOp: z.string(),
              stand: z.enum(SYSTEEMSTANDEN),
              uitkomst: z.enum(['aanvraag', 'geen aanvraag']).nullable(),
              mogelijk: z.array(mogelijkSchema),
            })
            .strict(),
        ),
      })
      .strict()
      .nullable(),
  })
  .strict();

const aantalSchema = z.object({ aantal: z.number().int(), totaal: centenSchema }).strict();
const aansluitregel = {
  vrijgegeven: aantalSchema,
  aangenomen: aantalSchema,
  uitgevoerd: aantalSchema,
  teruggeboekt: aantalSchema,
};
export const aansluitingSchema = z
  .object({
    /** De eerste dag van de maand. */
    maand: z.string(),
    nogBezig: z.boolean(),
    dagen: z.array(z.object({ dag: z.string(), ...aansluitregel }).strict()),
    totaal: z.object(aansluitregel).strict(),
    verschil: z.array(aantalSchema.extend({ stand: betaalstandSchema }).strict()),
    buitenHetSysteem: aantalSchema,
  })
  .strict();

export type Aantal = z.infer<typeof aantalSchema>;
export type Aansluiting = z.infer<typeof aansluitingSchema>;
export type Betaling = z.infer<typeof betalingSchema>;
export type Betalingen = z.infer<typeof betalingenSchema>;
export type Betaalstop = z.infer<typeof betaalstopSchema>;
export type BetalenStil = NonNullable<Betaalstop['stil']>;
export type BetalingNaHerstel = BetalenStil['betalingen'][number];
export type GevondenBetaling = BetalenStil['gevonden'][number];

export const haalBetalingen = async (): Promise<Betalingen> =>
  json(await haal('/api/inkomen/betalingen'), betalingenSchema);

/** `eersteDag` is de eerste dag van een maand; zonder is het deze maand. */
export const haalAansluiting = async (eersteDag: string | undefined): Promise<Aansluiting> =>
  json(
    await haal(`/api/inkomen/betalingen/aansluiting${eersteDag ? `?maand=${eersteDag.slice(0, 7)}` : ''}`),
    aansluitingSchema,
  );

const betaalpad = (kenmerk: string, handeling: string) =>
  `/api/inkomen/betalingen/${encodeURIComponent(kenmerk)}/${handeling}`;

/** `rekening` is het rekeningnummer op het scherm; is er intussen een ander, dan geeft de API niets vrij. */
export const geefBetalingVrij = ({ kenmerk, rekening }: Betaling): Promise<Handeling<Betaling>> =>
  stuurHandeling('POST', betaalpad(kenmerk, 'vrijgeven'), { rekening }, betalingSchema);

export const biedBetalingOpnieuwAan = ({ kenmerk, pogingen }: Betaling): Promise<Handeling<Betaling>> =>
  stuurHandeling('POST', betaalpad(kenmerk, 'opnieuw-aanbieden'), { poging: pogingen }, betalingSchema);

export const legBuitenHetSysteemBetaaldVast = (
  { kenmerk }: Betaling,
  invoer: { betaaldOp: string; toelichting: string },
): Promise<Handeling<Betaling>> =>
  stuurHandeling('POST', betaalpad(kenmerk, 'buiten-het-systeem-betaald'), invoer, betalingSchema);

export const haalBetaalstop = async (): Promise<Betaalstop> =>
  json(await haal('/api/inkomen/betaalstop'), betaalstopSchema);

const stoppad = (stop: string, handeling: string) => `/api/inkomen/betaalstop/${encodeURIComponent(stop)}/${handeling}`;
/** Deze routes geven niets terug (204). */
const NIETS = z.null();

export const gaBetalingNa = (stop: string, kenmerk: string): Promise<Handeling<null>> =>
  stuurHandeling('POST', stoppad(stop, `betalingen/${encodeURIComponent(kenmerk)}/nagegaan`), undefined, NIETS);

/** `zaaknummer` is null als de aanvraag er niet meer is. */
export const koppelBetaling = (stop: string, kenmerk: string, zaaknummer: string | null): Promise<Handeling<null>> =>
  stuurHandeling('POST', stoppad(stop, `gevonden/${encodeURIComponent(kenmerk)}`), { zaaknummer }, NIETS);

export const hervatBetalen = (stop: string): Promise<Handeling<null>> =>
  stuurHandeling('POST', stoppad(stop, 'hervatten'), undefined, NIETS);
