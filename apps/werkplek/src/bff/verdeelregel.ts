import { z } from 'zod';
import { haal } from '../sessie';
import { json } from './basis';
import { stuur, uitkomstVan, wieSchema, type Wijziging, wijzig } from './beheer';
import { verdeelsoortSchema } from './verdeelsoort';

// Hoe een team van de Wmo nieuwe meldingen verdeelt, met een ingangsdag (`/api/beheer/inrichting/verdeelregel/:team`; R-076, ADR-0052). Alleen met
// de rol `beheerder`. De schema's volgen precies de vaste velden van de API (`VERDEELREGEL_VELDEN` in
// apps/api/src/beheer/application/verdeelregel-beheren.ts). `strict`: komt er in de API een veld bij, dan faalt het scherm hardop, en niet stil.

/** Wat de beheerder kan kiezen; op wijk nog niet, want een melding uit het portaal heeft geen wijkcode. */
export const VERDEELKEUZES = ['caseload', 'geen'] as const;
export type Verdeelkeuze = (typeof VERDEELKEUZES)[number];

export const verdeeloverzichtSchema = z
  .object({
    team: z.object({ id: z.string(), naam: z.string() }).strict(),
    /** Hoe het team vandaag verdeelt. */
    nu: verdeelsoortSchema,
    /** Wat er nog ingaat, de vroegste eerst. */
    gepland: z.array(z.object({ ingangsdag: z.string(), soort: verdeelsoortSchema }).strict()),
    /** De laatst vastgelegde versie; een wijziging stuurt haar mee. */
    versie: z.number(),
    /** De laatste eerst. */
    wijzigingen: z.array(
      z
        .object({
          /** null bij wat er al stond toen het platform dit ging bijhouden. */
          tijdstip: z.string().nullable(),
          /** Wie het deed, of null als het buiten de werkplek om gebeurde of er al stond. */
          door: wieSchema.nullable(),
          soort: z.enum(['beginstand', 'vastgelegd', 'ingetrokken', 'verwijderd']),
          verdeling: verdeelsoortSchema,
          /** null: het geldt vanaf het begin. */
          ingangsdag: z.string().nullable(),
        })
        .strict(),
    ),
    meer: z.boolean(),
  })
  .strict();
export type Verdeeloverzicht = z.infer<typeof verdeeloverzichtSchema>;
export type GeplandeVerdeling = Verdeeloverzicht['gepland'][number];
export type Verdeelwijziging = Verdeeloverzicht['wijzigingen'][number];

export const verdeelgevolgenSchema = z
  .object({
    /** Op de ingangsdag; null als het team dan niet automatisch verdeelt. */
    consulenten: z.object({ doenMee: z.number(), afwezig: z.number(), nooitIngelogd: z.number() }).strict().nullable(),
    /** Wat er nu zonder consulent ligt. */
    meldingen: z.object({ krijgenConsulent: z.number(), blijvenLiggen: z.number() }).strict(),
  })
  .strict();
export type Verdeelgevolgen = z.infer<typeof verdeelgevolgenSchema>;

export interface Verdeelwens {
  soort: Verdeelkeuze;
  /** JJJJ-MM-DD, vandaag of later. */
  ingangsdag: string;
}

const pad = (team: string) => `/api/beheer/inrichting/verdeelregel/${encodeURIComponent(team)}`;

/** Wat er nu geldt, wat er gepland staat en wat er veranderde; twee auditregels, waarvan een voor de geschiedenis. */
export async function haalVerdeelregel(team: string): Promise<Verdeeloverzicht> {
  return json(await haal(pad(team)), verdeeloverzichtSchema);
}

/** Wat de keuze zou doen met de meldingen die er nu liggen. De API legt niets vast, en weigert al wat niet kan. */
export async function kijkVerdelingNa(
  team: string,
  wens: Verdeelwens,
): Promise<{ soort: 'gelukt'; gevolgen: Verdeelgevolgen } | Exclude<Wijziging, { soort: 'gelukt' }>> {
  try {
    const antwoord = await stuur('POST', `${pad(team)}/gevolgen`, wens);
    const uitkomst = await uitkomstVan(antwoord);
    if (uitkomst.soort === 'gelukt') return { soort: 'gelukt', gevolgen: await json(antwoord, verdeelgevolgenSchema) };
    return uitkomst.soort === 'onzeker' ? { soort: 'niet nagekeken' } : uitkomst;
  } catch {
    return { soort: 'niet nagekeken' };
  }
}

export const kiesVerdeling = (team: string, wens: Verdeelwens, versie: number) =>
  wijzig('POST', pad(team), { ...wens, versie });
/** Haalt weg wat er op deze dag zou ingaan. */
export const trekVerdelingIn = (team: string, ingangsdag: string, versie: number) =>
  wijzig('POST', `${pad(team)}/intrekken`, { ingangsdag, versie });
