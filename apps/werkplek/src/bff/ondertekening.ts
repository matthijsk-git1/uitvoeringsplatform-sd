import { z } from 'zod';
import { haal } from '../sessie';
import { json } from './basis';
import { beheerTeamSchema, type Domein, wieSchema, wijzig } from './beheer';

// Wie een besluit ondertekent, per domein en met een ingangsdag (`/api/beheer/inrichting/ondertekening/:domein`; R-074, ADR-0052). Alleen met
// de rol `beheerder`. De schema's volgen precies de vaste velden van de API (`ONDERTEKENING_VELDEN` in
// apps/api/src/beheer/application/ondertekening-beheren.ts). `strict`: komt er in de API een veld bij, dan faalt het scherm hardop, en niet stil.

const ondertekening = { functie: z.string().nullable(), mandaatbesluit: z.string().nullable() };

export const ondertekeningsoverzichtSchema = z
  .object({
    domein: beheerTeamSchema.shape.domein,
    /** Wat er vandaag geldt; null wat de gemeente niet instelde. */
    nu: z.object(ondertekening).strict(),
    /** Wat er nog ingaat, de vroegste eerst. */
    gepland: z.array(z.object({ ingangsdag: z.string(), ...ondertekening }).strict()),
    /** Hoeveel aangeboden besluiten met de ondertekening van vandaag nog op een antwoord wachten. */
    aangeboden: z.number(),
    /** De laatste eerst. */
    wijzigingen: z.array(
      z
        .object({
          /** null bij wat er al stond toen het platform dit ging bijhouden. */
          tijdstip: z.string().nullable(),
          /** Wie het deed, of null als het buiten de werkplek om gebeurde of er al stond. */
          door: wieSchema.nullable(),
          soort: z.enum(['beginstand', 'vastgelegd', 'ingetrokken']),
          ingangsdag: z.string(),
          ...ondertekening,
        })
        .strict(),
    ),
    meer: z.boolean(),
  })
  .strict();

export type Ondertekeningsoverzicht = z.infer<typeof ondertekeningsoverzichtSchema>;
export type GeplandeOndertekening = Ondertekeningsoverzicht['gepland'][number];
export type Ondertekeningswijziging = Ondertekeningsoverzicht['wijzigingen'][number];

export interface NieuweOndertekening {
  functie: string;
  mandaatbesluit: string;
  /** JJJJ-MM-DD, vandaag of later. */
  ingangsdag: string;
}

const pad = (domein: string) => `/api/beheer/inrichting/ondertekening/${encodeURIComponent(domein)}`;

/** Wat er nu geldt, wat er gepland staat en wat er veranderde; twee auditregels, waarvan een voor de geschiedenis. */
export async function haalOndertekening(domein: string): Promise<Ondertekeningsoverzicht> {
  return json(await haal(pad(domein)), ondertekeningsoverzichtSchema);
}

export const wijzigOndertekening = (domein: Domein, nieuw: NieuweOndertekening) => wijzig('POST', pad(domein), nieuw);
/** Haalt weg wat er op deze dag zou ingaan. */
export const trekOndertekeningIn = (domein: Domein, ingangsdag: string) =>
  wijzig('POST', `${pad(domein)}/intrekken`, { ingangsdag });
