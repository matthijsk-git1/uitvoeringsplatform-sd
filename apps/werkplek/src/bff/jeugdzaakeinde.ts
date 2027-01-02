import { z } from 'zod';
import { haal } from '../sessie';
import { json } from './basis';
import { stuurHandeling } from './handeling';
import { jeugdaanvraagPad, jeugdzaakkopSchema } from './jeugd';
import type { Jeugdhandeling } from './jeugdhandeling';
import { type Doorstuurinvoer, SOORTEN_ONTVANGER } from './zaakeinde';

// Een aanvraag jeugdhulp doorsturen, of de zaak sluiten zonder besluit en weer openen (R-095 en R-096 van jeugd; ADR-0055). De velden zijn die van de API
// (`JEUGDZAAKEINDE_VELDEN`, `JEUGDEINDEBRIEF_VELDEN`).

/** De lijst van de API (`JEUGDSLUITREDENEN`): een Jeugdzaak heeft altijd een aanvraag. */
export const JEUGDSLUITREDENEN = ['dubbel', 'overleden'] as const;
const sluitredenSchema = z.enum(JEUGDSLUITREDENEN);

/** Null als er niets naar de ouder ging: die had toen niet het gezag, of het kind is overleden. */
const kanaalSchema = z.enum(['portaal', 'post']).nullable();

const doorsturingSchema = z
  .object({
    soort: z.enum(SOORTEN_ONTVANGER),
    naar: z.string(),
    doorgestuurdOp: z.string(),
    reden: z.string(),
    vastgelegdOp: z.string(),
    door: z.string().nullable(),
    kanaal: kanaalSchema,
  })
  .strict();

const sluithandelingSchema = z
  .object({
    handeling: z.enum(['gesloten', 'heropend']),
    vastgelegdOp: z.string(),
    door: z.string().nullable(),
    reden: sluitredenSchema.nullable(),
    andereZaak: z.string().nullable(),
    kanaal: kanaalSchema,
  })
  .strict();
export type Jeugdsluithandeling = z.infer<typeof sluithandelingSchema>;

const kanNietSchema = z.enum([
  'nog niet opgepakt',
  'besluit aangeboden',
  'al vastgesteld',
  'al bekendgemaakt',
  'ingetrokken',
  'doorgestuurd',
  'zaak gesloten',
]);
export type JeugdKanNiet = z.infer<typeof kanNietSchema>;

/** `GET /api/jeugd/aanvragen/:id/einde`: hoe de zaak eindigde, wat er eerder gebeurde en wat nu kan. */
export const jeugdzaakeindeSchema = z
  .object({
    zaaknummer: z.string(),
    voorziening: z.string(),
    ontvangenOp: z.string(),
    doorsturing: doorsturingSchema.nullable(),
    /** De oudste eerst. */
    verloop: z.array(sluithandelingSchema),
    doorsturenKanNiet: kanNietSchema.nullable(),
    /** Waarom het niet naar een andere gemeente kan (R-047); naar een andere instantie dan wel. */
    andereGemeenteKanNiet: z.enum(['woonplaats niet in een andere gemeente']).nullable(),
    sluitenKanNiet: kanNietSchema.nullable(),
    heropenenKan: z.boolean(),
    sluitredenen: z.array(sluitredenSchema),
    zaakkop: jeugdzaakkopSchema,
  })
  .strict();
export type Jeugdzaakeinde = z.infer<typeof jeugdzaakeindeSchema>;

export const jeugdDoorgestuurdSchema = z
  .object({ id: z.string(), doorgestuurdOp: z.string(), kanaal: kanaalSchema })
  .strict();
export type JeugdDoorgestuurd = z.infer<typeof jeugdDoorgestuurdSchema>;
export const jeugdGeslotenSchema = z
  .object({ id: z.string(), geslotenOp: z.string(), reden: sluitredenSchema, kanaal: kanaalSchema })
  .strict();
export type JeugdGesloten = z.infer<typeof jeugdGeslotenSchema>;
export const jeugdHeropendSchema = z.object({ id: z.string(), heropendOp: z.string() }).strict();
export type JeugdHeropend = z.infer<typeof jeugdHeropendSchema>;

const bevestigingSchema = z
  .object({
    dagtekening: z.string(),
    aanvraagdatum: z.string(),
    voorziening: z.string(),
    kind: z.string(),
    reden: z.string(),
    gevolg: z.string(),
    daarna: z.string(),
  })
  .strict();

/** De bevestiging om af te drukken: zonder adres, en precies één van beide. */
export const jeugdeindebriefSchema = z
  .object({
    zaaknummer: z.string(),
    aan: z.string(),
    doorsturing: bevestigingSchema
      .extend({ soort: z.enum(SOORTEN_ONTVANGER), naar: z.string(), doorgestuurdOp: z.string() })
      .nullable(),
    sluiting: bevestigingSchema.extend({ geslotenOp: z.string() }).nullable(),
  })
  .strict();
export type Jeugdeindebrief = z.infer<typeof jeugdeindebriefSchema>;

/** De eigen zaken die de afgelopen zes weken zonder besluit dichtgingen (`GESLOTEN_JEUGDZAAK_VELDEN`), de laatste eerst. */
export const geslotenJeugdzakenSchema = z.array(
  z
    .object({
      id: z.string(),
      zaaknummer: z.string(),
      voorziening: z.string(),
      geslotenOp: z.string(),
      reden: sluitredenSchema,
    })
    .strict(),
);
export type GeslotenJeugdzaken = z.infer<typeof geslotenJeugdzakenSchema>;

/** Een auditregel per zaak met het doel `jeugdhulp beoordelen`. */
export async function haalGeslotenJeugdzaken(): Promise<GeslotenJeugdzaken> {
  return json(await haal('/api/jeugd/werkvoorraad/gesloten'), geslotenJeugdzakenSchema);
}

/** Undefined als de aanvraag niet bestaat of niet aan jou is toegewezen (404). */
export async function haalJeugdzaakeinde(aanvraag: string): Promise<Jeugdzaakeinde | undefined> {
  const antwoord = await haal(`${jeugdaanvraagPad(aanvraag)}/einde`);
  if (antwoord.status === 404) return undefined;
  return json(antwoord, jeugdzaakeindeSchema);
}

/** Niet terug te draaien. De API vraagt eerst wie het gezag heeft; daarvan hangt af of er iets naar de ouder gaat. */
export const stuurJeugdaanvraagDoor = (
  aanvraag: string,
  invoer: Doorstuurinvoer,
): Promise<Jeugdhandeling<JeugdDoorgestuurd>> =>
  stuurHandeling('POST', `${jeugdaanvraagPad(aanvraag)}/doorsturen`, invoer, jeugdDoorgestuurdSchema);

/** `andereZaak`, alleen bij `dubbel`, is het nummer van de zaak die doorloopt. Het dossier sluiten na een besluit (R-046) heeft een eigen route. */
export const sluitJeugdzaak = (
  aanvraag: string,
  { reden, andereZaak }: { reden: string; andereZaak?: string },
): Promise<Jeugdhandeling<JeugdGesloten>> =>
  stuurHandeling(
    'POST',
    `${jeugdaanvraagPad(aanvraag)}/sluiten-zonder-besluit`,
    { reden, ...(andereZaak === undefined ? {} : { andereZaak }) },
    jeugdGeslotenSchema,
  );

export const heropenJeugdzaak = (aanvraag: string): Promise<Jeugdhandeling<JeugdHeropend>> =>
  stuurHandeling('POST', `${jeugdaanvraagPad(aanvraag)}/heropenen`, undefined, jeugdHeropendSchema);

/** De bevestiging openen; de API vraagt eerst opnieuw wie het gezag heeft, en legt het openen vast. */
export const openJeugdeindebrief = (aanvraag: string): Promise<Jeugdhandeling<Jeugdeindebrief>> =>
  stuurHandeling('POST', `${jeugdaanvraagPad(aanvraag)}/einde/brief`, undefined, jeugdeindebriefSchema);
