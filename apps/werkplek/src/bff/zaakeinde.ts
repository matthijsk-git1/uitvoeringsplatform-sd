import { z } from 'zod';
import { metPeildatum } from '../adres';
import { haal } from '../sessie';
import { json } from './basis';
import { post, type Uitkomst, uitkomst, vanMelding } from './besluit';
import { cliëntSchema } from './client';
import { intrekwegSchema } from './intrekking';
import { zaakkopSchema } from './werkvoorraad';

// Een zaak doorsturen, of sluiten zonder besluit en weer openen (R-091 en R-092 van wmo-aanvraag; ADR-0055).

/** De lijsten van de API (`SOORTEN_ONTVANGER` en `SLUITREDENEN`). */
export const SOORTEN_ONTVANGER = ['andere gemeente', 'andere instantie'] as const;
export type SoortOntvanger = (typeof SOORTEN_ONTVANGER)[number];
export const SLUITREDENEN = ['cliënt wil niet verder', 'geen aanvraag gedaan', 'dubbel', 'overleden'] as const;
const sluitredenSchema = z.enum(SLUITREDENEN);
export type Sluitreden = z.infer<typeof sluitredenSchema>;

const kanaalSchema = z.enum(['portaal', 'post']);
const betreftSchema = z.enum(['melding', 'aanvraag']);

const doorsturingSchema = z.object({
  soort: z.enum(SOORTEN_ONTVANGER),
  naar: z.string(),
  doorgestuurdOp: z.string(),
  reden: z.string(),
  vastgelegdOp: z.string(),
  /** De weergavenaam van wie het vastlegde, of null als de gemeente haar niet kent. */
  door: z.string().nullable(),
  kanaal: kanaalSchema,
});

const sluithandelingSchema = z.object({
  handeling: z.enum(['gesloten', 'heropend']),
  dag: z.string(),
  door: z.string().nullable(),
  reden: sluitredenSchema.nullable(),
  latenWeten: z.object({ dag: z.string(), weg: intrekwegSchema }).nullable(),
  andereZaak: z.string().nullable(),
  /** Null bij het weer openen en na een overlijden: dan gaat er niets naar de inwoner. */
  kanaal: kanaalSchema.nullable(),
  /** De zaak ging open doordat er alsnog een aanvraag kwam. */
  bijAanvraag: z.boolean(),
});
export type Sluithandeling = z.infer<typeof sluithandelingSchema>;

const kanNietSchema = z.enum([
  'ingetrokken',
  'al vastgesteld',
  'al bekendgemaakt',
  'doorgestuurd',
  'zaak gesloten',
  'besluit aangeboden',
]);
export type KanNiet = z.infer<typeof kanNietSchema>;

/** `GET /api/meldingen/:id/einde`: hoe de zaak eindigde, wat er eerder gebeurde en wat nu kan. */
export const zaakeindeSchema = z.object({
  zaaknummer: z.string(),
  cliënt: cliëntSchema,
  betreft: betreftSchema,
  ontvangenOp: z.string(),
  doorsturing: doorsturingSchema.nullable(),
  /** De oudste eerst. */
  verloop: z.array(sluithandelingSchema),
  doorsturenKanNiet: kanNietSchema.nullable(),
  sluitenKanNiet: kanNietSchema.nullable(),
  heropenenKan: z.boolean(),
  sluitredenen: z.array(sluitredenSchema),
  geenAanvraagVanaf: z.string().nullable(),
  zaakkop: zaakkopSchema,
});
export type Zaakeinde = z.infer<typeof zaakeindeSchema>;

export const doorgestuurdSchema = z.object({ melding: z.string(), doorgestuurdOp: z.string(), kanaal: kanaalSchema });
export type Doorgestuurd = z.infer<typeof doorgestuurdSchema>;
export const geslotenSchema = z.object({
  melding: z.string(),
  reden: sluitredenSchema,
  geslotenOp: z.string(),
  kanaal: kanaalSchema.nullable(),
});
export type Gesloten = z.infer<typeof geslotenSchema>;
export const heropendSchema = z.object({ melding: z.string(), heropendOp: z.string() });
export type Heropend = z.infer<typeof heropendSchema>;

const bevestigingSchema = z.object({
  dagtekening: z.string(),
  betreft: betreftSchema,
  ontvangenOp: z.string(),
  reden: z.string(),
  gevolg: z.string(),
  daarna: z.string(),
});

/** De bevestiging om af te drukken (`EINDEBRIEF_VELDEN` in de API): zonder adres, en precies één van beide. */
export const eindebriefSchema = z.object({
  zaaknummer: z.string(),
  aan: z.string(),
  doorsturing: bevestigingSchema
    .extend({ soort: z.enum(SOORTEN_ONTVANGER), naar: z.string(), doorgestuurdOp: z.string() })
    .nullable(),
  sluiting: bevestigingSchema.extend({ geslotenOp: z.string() }).nullable(),
});
export type Eindebrief = z.infer<typeof eindebriefSchema>;

/** Undefined als de melding niet bestaat of niet aan jou is toegewezen (404). */
export async function haalZaakeinde(melding: string, peildatum?: string): Promise<Zaakeinde | undefined> {
  const antwoord = await haal(metPeildatum(`${vanMelding(melding)}/einde`, peildatum));
  if (antwoord.status === 404) return undefined;
  return json(antwoord, zaakeindeSchema);
}

export interface Doorstuurinvoer {
  soort: SoortOntvanger;
  naar: string;
  dag: string;
  reden: string;
}

/** `POST /api/meldingen/:id/doorsturen`. Niet terug te draaien. */
export const stuurDoor = (melding: string, invoer: Doorstuurinvoer): Promise<Uitkomst<Doorgestuurd>> =>
  uitkomst(post(`${vanMelding(melding)}/doorsturen`, invoer), doorgestuurdSchema);

export interface Sluitinvoer {
  reden: Sluitreden;
  /** Alleen bij `cliënt wil niet verder`. */
  dag?: string;
  weg?: string;
  /** Alleen bij `dubbel`: het nummer van de zaak die doorloopt. */
  andereZaak?: string;
}

/** `POST /api/meldingen/:id/sluiten`. */
export const sluitZaak = (melding: string, invoer: Sluitinvoer): Promise<Uitkomst<Gesloten>> =>
  uitkomst(post(`${vanMelding(melding)}/sluiten`, invoer), geslotenSchema);

/** `POST /api/meldingen/:id/heropenen`. */
export const heropenZaak = (melding: string): Promise<Uitkomst<Heropend>> =>
  uitkomst(post(`${vanMelding(melding)}/heropenen`, {}), heropendSchema);

/** De bevestiging openen om af te drukken; de API legt het openen vast. */
export const openEindebrief = (melding: string): Promise<Uitkomst<Eindebrief>> =>
  uitkomst(post(`${vanMelding(melding)}/einde/brief`, {}), eindebriefSchema);
