import { z } from 'zod';
import { haal } from '../sessie';
import { json } from './basis';
import { wieSchema, wijzig } from './beheer';
import { verdeelkeuzeSchema } from './verdeelsoort';

// Welk team van de Wmo de nieuwe meldingen uit een wijk krijgt, met een ingangsdag (`/api/beheer/inrichting/wijken`; R-082, ADR-0027). Alleen met de rol
// `beheerder`. De schema's volgen precies de vaste velden van de API (`WIJKEN_VELDEN` in apps/api/src/beheer/application/wijken-beheren.ts). `strict`:
// komt er in de API een veld bij, dan faalt het scherm hardop, en niet stil.

const teamSchema = z.object({ id: z.string(), naam: z.string() }).strict();

const wijkSchema = z
  .object({
    wijkcode: z.string(),
    naam: z.string(),
    /** Staat niet meer in de laatst ingelezen tabel. */
    vervallen: z.boolean(),
    /** Het team van vandaag. */
    team: teamSchema.nullable(),
    /** Wat er nog ingaat, de vroegste eerst. */
    gepland: z.array(z.object({ ingangsdag: z.string(), team: teamSchema.nullable() }).strict()),
    /** Het nummer van de laatste vastlegging; een wijziging stuurt het mee. */
    versie: z.number(),
  })
  .strict();

export const wijkenSchema = z
  .object({
    /** De peildatum van de tabel met wijken; null als de leverancier haar nog niet inlas (R-081). */
    peildatum: z.string().nullable(),
    verouderd: z.boolean(),
    /** Het team dat een melding krijgt waarvan de wijk onbekend is of geen team heeft. */
    zonderWijk: teamSchema.nullable(),
    wijken: z.array(wijkSchema),
    /** De teams om uit te kiezen, met hoe ze vandaag verdelen (R-009). */
    teams: z.array(teamSchema.extend({ verdeling: verdeelkeuzeSchema }).strict()),
    /** De laatste eerst. */
    wijzigingen: z.array(
      z
        .object({
          tijdstip: z.string(),
          /** Wie het deed, of null als het buiten de werkplek om gebeurde. */
          door: wieSchema.nullable(),
          soort: z.enum(['vastgelegd', 'ingetrokken']),
          wijkcode: z.string(),
          team: teamSchema.nullable(),
          ingangsdag: z.string(),
        })
        .strict(),
    ),
    meer: z.boolean(),
  })
  .strict();
export type Wijkoverzicht = z.infer<typeof wijkenSchema>;
export type Wijk = Wijkoverzicht['wijken'][number];

export interface Wijkwens {
  /** null: de wijk hoort vanaf die dag bij geen team. */
  team: string | null;
  /** JJJJ-MM-DD, vandaag of later. */
  ingangsdag: string;
}

const PAD = '/api/beheer/inrichting/wijken';
const pad = (wijkcode: string) => `${PAD}/${encodeURIComponent(wijkcode)}`;

/** Alle wijken, met wat er gepland staat en wat er veranderde; twee auditregels, waarvan een voor de geschiedenis. */
export async function haalWijken(): Promise<Wijkoverzicht> {
  return json(await haal(PAD), wijkenSchema);
}

export const koppelWijk = (wijkcode: string, wens: Wijkwens, versie: number) =>
  wijzig('POST', pad(wijkcode), { ...wens, versie });
/** Haalt weg wat er op deze dag zou ingaan. */
export const trekWijkIn = (wijkcode: string, ingangsdag: string, versie: number) =>
  wijzig('POST', `${pad(wijkcode)}/intrekken`, { ingangsdag, versie });
